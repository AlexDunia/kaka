import assert from 'node:assert/strict'
import { createSSRApp } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createServer } from 'vite'

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
globalThis.location = new URL('http://localhost:5174/')
const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: 'custom',
})
try {
  const { default: Door } = await server.ssrLoadModule(
    '/src/components/event-workspace/WorkspaceDoorCheckin.vue',
  )
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:pathMatch(.*)*', component: { render: () => null } }],
  })
  await router.push('/dashboard/events/31?view=checkin')
  let state
  let refreshes = 0
  const app = createSSRApp(Door, {
    eventId: 31,
    overview: { event: { id: 31, title: 'Sample event', ticket_mode: 'paid' } },
    onRefresh: () => refreshes++,
  })
  app.use(createPinia()).use(router)
  app.mixin({
    created() {
      if (this.$.type.__name === Door.__name) state = this.$.setupState
    },
  })
  await renderToString(app)
  const guest = { ticket_public_id: 'sample-ticket' }
  let release
  state.model.recordMovement = () => new Promise((resolve) => (release = resolve))
  const scan = state.record(guest, 'in', 1)
  assert.equal(refreshes, 0, 'Overview waits for server confirmation')
  release({ ok: true, message: '1 entry recorded.' })
  assert.equal(await scan, true)
  assert.equal(refreshes, 1, 'A confirmed entry refreshes Overview')
  state.model.recordMovement = async () => ({ ok: true, message: '1 exit recorded.' })
  await state.record(guest, 'out', 1)
  assert.equal(refreshes, 2, 'A confirmed exit refreshes Overview')
  state.model.recordMovement = async () => ({ ok: false, message: 'Entrance closed.' })
  assert.equal(await state.record(guest, 'in', 1), false)
  assert.equal(refreshes, 2, 'A denied scan does not imply a changed attendance total')
  console.log('PASS: Overview refreshes only after confirmed entries and exits')
} finally {
  await server.close()
}
