import assert from 'node:assert/strict'
import { createSSRApp } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createServer } from 'vite'

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
globalThis.location = new URL('http://localhost:5174/')
globalThis.matchMedia = () => ({ matches: true })
let copied
Object.defineProperty(globalThis, 'navigator', {
  configurable: true,
  value: { clipboard: { writeText: async (text) => (copied = text) } },
})
const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: 'custom',
})
try {
  async function capture(path, props) {
    const { default: Component } = await server.ssrLoadModule(path)
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/events/:id/:slug', name: 'event-details', component: { render: () => null } },
        { path: '/:pathMatch(.*)*', component: { render: () => null } },
      ],
    })
    await router.push('/dashboard/events/31?view=share')
    const app = createSSRApp(Component, props)
    app.use(createPinia()).use(router)
    let state
    app.mixin({
      created() {
        if (this.$.type.__name === Component.__name) state = this.$.setupState
      },
    })
    const html = await renderToString(app)
    return { html, state }
  }
  const path = '/src/components/EventPublishedDialog.vue'
  const original = await capture(path, { title: 'Sample event', url: 'https://example.com/event' })
  assert.match(original.html, /Your event <em[^>]*>is live/)
  assert.match(original.html, /Create social links/)
  await original.state.copyLink()
  assert.equal(copied, 'https://example.com/event')
  const social = await capture(path, {
    title: 'Sample event',
    variant: 'social-links',
    image: 'https://example.com/event-cover.jpg',
    copyValue: 'WhatsApp\nhttps://example.com/wa',
  })
  assert.match(social.html, /Your sharing links are ready/)
  assert.ok(
    !social.html.includes('event-cover.jpg'),
    'Sharing success must not show the event cover',
  )
  assert.ok(!social.html.includes('<em'), 'Sharing success uses a plain heading')
  assert.match(social.html, /link\.png/)
  assert.match(social.html, /<img class="(?=[^"]*publish-celebration)(?=[^"]*is-ready)[^"]*"/)
  for (const label of ['View sharing links', 'Download links', 'Copy all links'])
    assert.ok(social.html.includes(label))
  await social.state.copyLink()
  assert.equal(copied, 'WhatsApp\nhttps://example.com/wa')
  navigator.clipboard.writeText = async () => {
    throw new Error('Clipboard blocked')
  }
  await social.state.copyLink()
  assert.match(social.state.copyFeedback, /could not copy/)
  const promotion = await capture('/src/components/event-workspace/WorkspacePromote.vue', {
    eventId: 31,
    overview: { event: { id: 31, title: 'Sample event' } },
  })
  let closes = 0
  promotion.state.createDialog = { open: true, close: () => closes++ }
  promotion.state.selected = ['whatsapp']
  promotion.state.links = [{ source_code: 'wa', label: 'WhatsApp' }]
  assert.equal(promotion.state.linksReady, false)
  await promotion.state.generateLinks()
  assert.equal(promotion.state.linksReady, true)
  assert.equal(closes, 1)
  assert.equal(promotion.state.ready.length, 1)
  promotion.state.linksReady = false
  promotion.state.createDialog.open = false
  await promotion.state.generateLinks()
  assert.equal(promotion.state.linksReady, false, 'A dismissed dialog stays dismissed')
  promotion.state.createDialog.open = true
  promotion.state.selected = ['instagram']
  const { default: api } = await server.ssrLoadModule('/src/api/axios.js')
  api.get = async () => ({ data: {} })
  api.post = async () => {
    throw new Error('Connection failed')
  }
  await promotion.state.generateLinks()
  assert.equal(promotion.state.linksReady, false, 'Failed generation must not show success')
  assert.equal(promotion.state.phase, 'choose')
  assert.ok(promotion.state.linkError)
  console.log(
    'PASS: shared success design, original event behavior, copying, and confirmed generation',
  )
} finally {
  await server.close()
}
