import assert from 'node:assert/strict'
import { createSSRApp } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createServer } from 'vite'

const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: 'custom',
})
try {
  const { default: Codes } = await server.ssrLoadModule(
    '/src/components/event-workspace/WorkspaceDiscountCodes.vue',
  )
  const codes = [
    {
      code: 'FRIENDS',
      name: 'Friends',
      partner: '',
      type: 'percent',
      value: 15,
      eligible: ['all'],
      used: 3,
      limit: 100,
      status: 'available',
    },
    {
      code: 'VIP10',
      name: 'VIP offer',
      partner: 'Ada',
      type: 'fixed',
      value: 1000,
      eligible: ['2'],
      used: 0,
      limit: 20,
      status: 'paused',
    },
  ]
  async function capture(search = '', filter = 'all', rows = codes) {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/:pathMatch(.*)*', component: { render: () => null } }],
    })
    await router.push('/dashboard/events/31?view=share&tab=discounts&discountPage=2')
    let state
    const events = []
    const app = createSSRApp(Codes, {
      codes: rows,
      eventId: 31,
      overview: { ticket_types: [{ id: 2, name: 'VIP' }], revenue: { currency: 'NGN' } },
      codeStatus: (code) => code.status,
      onNavigate: (query) => events.push(query),
      onNotify: (message) => events.push(message),
    })
    app.use(router)
    app.mixin({
      created() {
        if (this.$.type.__name !== Codes.__name) return
        state = this.$.setupState
        state.search = search
        state.filter = filter
      },
    })
    return { html: await renderToString(app), state, events }
  }
  const all = await capture()
  assert.match(all.html, /<header[^>]*rh-d13-list-head/)
  assert.doesNotMatch(
    all.html,
    /Discount codes on this page|Available codes on this page|Uses recorded for codes on this page|Search and filter the codes on this page/,
  )
  const toolbar = all.html.match(/<div class="rh-d13-tools"[\s\S]*?<\/div>/)?.[0]
  assert.ok(toolbar)
  for (const id of ['rh-d13-search', 'rh-d13-filter', 'rh-d13-export'])
    assert.match(toolbar, new RegExp(`id="${id}"`))
  assert.ok(all.html.indexOf('rh-d13-list-head') < all.html.indexOf('rh-d13-tools'))
  assert.ok(all.html.indexOf('rh-d13-tools') < all.html.indexOf('<table'))
  assert.equal((all.html.match(/scope="col"/g) || []).length, 6)
  assert.match(all.html, /<caption[^>]*>\s*Discount codes, offers, usage and status on this page/)
  assert.match(all.html, /tabindex="0"/)
  assert.equal(all.state.filtered.length, 2)
  const combined = await capture('Ada', 'paused')
  assert.equal(combined.state.filtered.length, 1)
  assert.equal(combined.state.filtered[0].code, 'VIP10')
  const unavailable = await capture('Ada', 'available')
  assert.equal(unavailable.state.filtered.length, 0)
  assert.match(unavailable.html, /No matching discount codes/)
  const empty = await capture('', 'all', [])
  assert.match(empty.html, /You haven&#39;t created a discount code yet/)
  all.state.showDetails(codes[0])
  assert.deepEqual(all.events.at(-1), {
    view: 'promo',
    screen: 'discount',
    code: 'FRIENDS',
    discountPage: '2',
  })
  all.state.openEditor(codes[0])
  assert.deepEqual(all.events.at(-1), {
    view: 'promo',
    screen: 'edit-discount',
    code: 'FRIENDS',
    discountPage: '2',
  })
  let download,
    clicked = false,
    blob
  globalThis.document = {
    body: { append() {} },
    createElement: () =>
      (download = {
        click: () => {
          clicked = true
        },
        remove() {},
      }),
  }
  URL.createObjectURL = (value) => {
    blob = value
    return 'blob:discount-test'
  }
  URL.revokeObjectURL = () => {}
  all.state.exportCodes()
  assert.equal(clicked, true)
  assert.equal(download.download, 'rushhour-discount-codes.csv')
  assert.match(await blob.text(), /FRIENDS/)
  assert.match(await blob.text(), /VIP10/)
  assert.equal(all.events.at(-1), 'Discount codes exported.')
  console.log(
    'PASS: table heading/toolbar hierarchy, accessible columns, combined search/filter, empty states, detail/edit navigation, and CSV download',
  )
} finally {
  await server.close()
}
