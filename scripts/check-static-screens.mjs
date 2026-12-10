import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import vue from '@vitejs/plugin-vue'
import { createSSRApp } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { createPinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
const values = new Map([['rushhour:preview:v1:active', 'true']])
const storage = {
  getItem: (k) => values.get(k) ?? null,
  setItem: (k, v) => values.set(k, v),
  removeItem: (k) => values.delete(k),
}
globalThis.localStorage = storage
globalThis.sessionStorage = storage
globalThis.window = {
  localStorage: storage,
  sessionStorage: storage,
  location: { origin: 'http://localhost:5174' },
  matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }),
}
globalThis.location = { href: 'http://localhost:5174/dashboard/events/700001' }
const server = await createServer({
  configFile: false,
  plugins: [vue()],
  optimizeDeps: { noDiscovery: true, include: [] },
  resolve: { alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) } },
  server: { middlewareMode: true },
  appType: 'custom',
})
try {
  const { staticAdapter } = await server.ssrLoadModule('/src/demo/adapter.js')
  const overview = (await staticAdapter({ url: '/dashboard/events/700001/overview' })).data.data
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:pathMatch(.*)*', component: { template: '<div />' } }],
  })
  await router.push('/dashboard/events/700001')
  await router.isReady()
  const screens = [
    ['/src/components/event-workspace/WorkspaceOverview.vue', { overview }],
    ...['attendees', 'discounts', 'discount-form', 'settings', 'promote', 'checkin', 'payout'].map(
      (page) => [
        '/src/components/event-workspace/WorkspaceViews.vue',
        { page, overview, eventId: 700001 },
      ],
    ),
    ['/src/components/event-workspace/WorkspacePromoterReport.vue', { eventId: 700001 }],
    ['/src/components/StaticPreviewBar.vue', {}],
    ['/src/components/LoginForm.vue', {}],
  ]
  for (const [file, props] of screens) {
    const component = (await server.ssrLoadModule(file)).default
    const app = createSSRApp(component, props)
    app.use(createPinia())
    app.use(router)
    const html = await renderToString(app)
    assert.ok(html.length > 50, `${file} should render`)
    console.log(`PASS render: ${file.split('/').at(-1)} ${props.page || ''}`)
  }
} finally {
  await server.close()
}
