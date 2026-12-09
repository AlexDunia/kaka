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
  async function capture(search = '', filter = 'all', rows = codes, performance) {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/events/:id-:slug', name: 'event-details', component: { render: () => null } },
        { path: '/:pathMatch(.*)*', component: { render: () => null } },
      ],
    })
    await router.push('/dashboard/events/31?view=share&tab=discounts&discountPage=2')
    let state
    const events = []
    const app = createSSRApp(Codes, {
      codes: rows,
      eventId: 31,
      overview: {
        ticket_types: [{ id: 2, name: 'VIP' }],
        revenue: { currency: 'NGN' },
        promotion_performance: { discounts: performance, codes_created: 36, times_used: 43 },
      },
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
  assert.match(all.html, /Discount codes you&#39;ve created|Discount codes you've created/)
  assert.match(all.html, /Your most purchased code/)
  assert.match(all.html, /id="rh-code-total"[^>]*>36</)
  assert.match(all.html, /id="rh-code-uses"[^>]*>43</)
  assert.match(all.html, /Times your codes were used/)
  assert.doesNotMatch(all.html, /Codes ready to use|Most purchases:/)
  assert.match(all.html, /id="rh-code-leading"[^>]*>Not available</)
  const unused = await capture('', 'all', codes, [])
  assert.match(unused.html, /id="rh-code-leading"[^>]*>No purchases yet</)
  const top = await capture('', 'all', codes, [{ code: 'FRIENDS', purchases: 43 }])
  assert.match(top.html, /id="rh-code-leading"[^>]*>Friends</)
  assert.match(top.html, /43 purchases/)
  const namedTop = await capture(
    '',
    'all',
    [{ ...codes[0], partner: 'Lagos community' }],
    [{ code: codes[0].code, purchases: 300 }],
  )
  assert.match(namedTop.html, /id="rh-code-leading"[^>]*>Lagos community</)
  assert.match(namedTop.html, /rh-code-leading-code/)
  assert.match(namedTop.html, /300 purchases on/)
  assert.ok(
    namedTop.html.indexOf('300 purchases on') < namedTop.html.indexOf('id="rh-code-leading"'),
  )
  assert.ok(
    namedTop.html.indexOf('id="rh-code-leading"') < namedTop.html.indexOf('rh-code-leading-code'),
  )
  assert.doesNotMatch(namedTop.html, /Most purchases:/)
  assert.doesNotMatch(all.html, /No additional date restriction|Creator guest offer/)
  assert.match(all.html, /Code - <em>FRIENDS<\/em>/)
  assert.match(all.html, /Copy link for FRIENDS/)
  assert.equal(all.state.discountLink(codes[0]), '/events/31-event?discount=FRIENDS')
  const dated = await capture('', 'all', [{ ...codes[0], start: '2026-12-10', end: '2026-12-18' }])
  assert.match(dated.html, /rh-d13-condition/)
  assert.match(dated.html, /10 Dec 2026/)
  const restricted = await capture('', 'all', [{ ...codes[0], eligible: ['2'] }])
  assert.match(restricted.html, /class="rh-d13-eligible">VIP<\/span>/)
  assert.doesNotMatch(restricted.html, /rh-d13-condition/)
  assert.match(dated.html, /rh-d13-note rh-d13-condition/)
  assert.match(all.html, /<header[^>]*rh-d13-list-head/)
  assert.doesNotMatch(
    all.html,
    /Discount codes on this page|Available codes on this page|Uses recorded for codes on this page|Search and filter the codes on this page/,
  )
  const listHeader = all.html.match(/<header[^>]*rh-d13-list-head[\s\S]*?<\/header>/)?.[0]
  assert.match(listHeader, /Your discount codes/)
  assert.match(listHeader, /rh-d13-search/)
  assert.match(listHeader, /rh-d13-filter/)
  assert.doesNotMatch(all.html, /Download codes|rh-d13-export/)
  assert.match(listHeader, /rh-d13-filter-icon/)
  assert.doesNotMatch(all.html, /rh-discount-creator-phrase|with or without creators/)
  assert.match(all.html, /<rect x="8" y="8" width="12" height="12" rx="2"/)
  assert.doesNotMatch(all.html, /Scroll to see all columns/)
  assert.match(all.html, /aria-label="Search discount codes"/)
  assert.match(all.html, /aria-expanded="false"/)
  assert.equal(all.state.searchOpen, false)
  await all.state.toggleSearch()
  assert.equal(all.state.searchOpen, true)
  await all.state.toggleSearch()
  assert.equal(all.state.searchOpen, false)
  const toolbar = all.html.match(/<div class="rh-d13-tools"[\s\S]*?<\/div>/)?.[0]
  assert.ok(toolbar)
  for (const id of ['rh-d13-search', 'rh-d13-filter'])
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
  console.log(
    'PASS: table heading/toolbar hierarchy, accessible columns, combined search/filter, empty states, detail/edit navigation, and compact search/filter toolbar',
  )
} finally {
  await server.close()
}
