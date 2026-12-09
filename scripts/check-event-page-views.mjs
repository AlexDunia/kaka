import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createSSRApp } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createServer } from 'vite'

globalThis.window = {
  crypto: { randomUUID },
  matchMedia: () => ({ matches: false }),
  location: new URL('http://localhost:5174/'),
}
globalThis.document = { hidden: false }
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
globalThis.sessionStorage = globalThis.localStorage
const server = await createServer({
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: 'custom',
})
try {
  const { default: Page } = await server.ssrLoadModule('/src/pages/EventDetails.vue')
  const api = (await server.ssrLoadModule('/src/api/axios.js')).default
  const tracking = await server.ssrLoadModule('/src/services/eventViewService.js')
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/events/:id/:slug?', name: 'event-details', component: {} }],
  })
  await router.push('/events/12/concert')
  let state
  const app = createSSRApp(Page)
  app.use(createPinia()).use(router)
  app.mixin({
    created() {
      if (this.$.type.__name === Page.__name) state = this.$.setupState
    },
  })
  await renderToString(app)
  const calls = []
  let offline = false
  api.post = async (url, payload) => {
    calls.push({ url, ...payload })
    if (offline) throw Error('offline')
  }
  const flush = () => tracking.settleEventTracking()
  state.eventStore.currentEvent = { id: 12, created_by: 99 }
  state.loading = false
  state.trackCurrentSource(12)
  state.trackCurrentSource(12)
  await flush()
  assert.equal(calls.length, 1, 'Duplicate callbacks for one display send one request')
  state.route.params.slug = 'canonical-concert'
  state.trackCurrentSource(12)
  await flush()
  assert.equal(calls.length, 1, 'Canonical slug replacement is the same display')
  state.restorePage({ persisted: true })
  await flush()
  assert.equal(calls.length, 2, 'Returning through the browser back/forward cache is a new display')
  assert.notEqual(calls[0].view_id, calls[1].view_id)
  assert.equal(calls[0].visitor_id, calls[1].visitor_id)
  document.hidden = true
  state.route.query.src = 'ig'
  state.trackCurrentSource(12)
  await flush()
  assert.equal(calls.length, 2, 'A background page waits until displayed')
  document.hidden = false
  state.trackVisiblePage()
  await flush()
  assert.equal(calls.length, 3)
  assert.equal(calls[2].source_code, 'ig')
  state.authStore.user = { id: 99 }
  state.authStore.initialized = true
  state.restorePage({ persisted: true })
  await flush()
  assert.equal(calls.length, 3, 'Owner previews do not send audience tracking')
  state.authStore.user = null
  offline = true
  state.trackCurrentSource(12)
  await flush()
  assert.equal(calls.length, 5, 'Offline tracking has one bounded retry')
  offline = false
  state.trackCurrentSource(12)
  await flush()
  assert.equal(calls.length, 6)
  assert.equal(
    calls[3].view_id,
    calls[5].view_id,
    'Recovery reuses the display ID after a lost response',
  )
  console.log(
    'PASS public-page display lifecycle, duplicate callbacks, owner previews, visibility, return visits and retry recovery',
  )
} finally {
  await server.close()
}
