import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { createRenderer, createSSRApp, h, nextTick, ssrContextKey } from 'vue'
import { createPinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import { createServer } from 'vite'
import vue from '@vitejs/plugin-vue'
import { renderToString } from '@vue/server-renderer'

const values = new Map([['rushhour:preview:v1:active', 'true']])
const storage = {
  getItem: (key) => values.get(key) ?? null,
  setItem: (key, value) => values.set(key, value),
  removeItem: (key) => values.delete(key),
}
globalThis.localStorage = storage
globalThis.window = {
  localStorage: storage,
  location: new URL('http://localhost:5174'),
  addEventListener() {},
  removeEventListener() {},
  matchMedia: () => ({ matches: true }),
}
globalThis.document = {
  visibilityState: 'visible',
  addEventListener() {},
  removeEventListener() {},
  querySelector: () => null,
  getElementById: () => null,
}
globalThis.BroadcastChannel = undefined
const server = await createServer({
  configFile: false,
  plugins: [vue()],
  optimizeDeps: { noDiscovery: true, include: [] },
  resolve: { alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) } },
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
})
const renderer = createRenderer({
  createElement: () => ({ children: [], style: {}, setAttribute() {}, removeAttribute() {} }),
  createText: () => ({}),
  createComment: () => ({}),
  insert: (child, parent) => parent.children.push(child),
  remove() {},
  setText() {},
  setElementText() {},
  patchProp() {},
  parentNode() {},
  nextSibling() {},
})
let app
try {
  const { staticAdapter } = await server.ssrLoadModule('/src/demo/adapter.js')
  const overview = (await staticAdapter({ url: '/dashboard/events/700001/overview' })).data.data
  const sales = (
    await staticAdapter({ url: '/event-operations/700001/purchases', params: { group_orders: 1 } })
  ).data
  const id = sales.data[0].order.public_id
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:pathMatch(.*)*', component: {} }],
  })
  await router.push(`/dashboard/events/700001?view=purchase&order=${id}`)
  const component = (
    await server.ssrLoadModule('/src/components/event-workspace/WorkspaceAttendees.vue')
  ).default
  const pinia = createPinia()
  const { useAuthStore } = await server.ssrLoadModule('/src/stores/auth.js')
  useAuthStore(pinia).user = { id: 700001 }
  let state
  let navigation
  app = renderer.createApp(
    { ...component, render: () => h('div') },
    {
      page: 'attendees',
      overview,
      eventId: 700001,
      onNavigate: (query) => {
        navigation = router.push({ query })
      },
    },
  )
  const errors = []
  app.config.errorHandler = (error) => {
    errors.push(error.message)
    console.log('Render error:', error.message)
  }
  app.config.warnHandler = () => {}
  app.mixin({
    mounted() {
      if (this.$.type.__name === 'WorkspaceAttendees') state = this.$.setupState
    },
  })
  app.provide(ssrContextKey, {})
  app.use(pinia).use(router)
  app.mount({ children: [] })
  await state.model.refresh()
  await new Promise((resolve) => setTimeout(resolve, 600))
  await nextTick()
  assert.deepEqual(errors, [], 'Sale details should render without errors')
  assert.equal(state.pageSkeleton, false, 'Sale details must finish loading')
  assert.equal(state.selectedOrder.id, id)
  assert.equal(state.selectedOrder.payment, 'paid')
  assert.ok(state.selectedOrder.amountPaidMinor > 0)
  assert.ok(state.purchaseGuests.length > 0)
  const readyApp = createSSRApp(
    { ...component, setup: () => state },
    { page: 'purchase', overview, eventId: 700001 },
  )
  readyApp.use(pinia).use(router)
  const html = await renderToString(readyApp)
  assert.ok(html.includes(state.selectedOrder.buyer))
  assert.ok(html.includes(state.selectedOrder.email))
  assert.ok(html.includes('Paid'))
  assert.ok(html.includes(state.purchaseGuests[0].name))
  assert.ok(!html.includes('Loading purchase details'))
  assert.ok(state.selectedOrder.lines.every((line) => line.amount_paid_minor > 0))
  assert.ok(html.includes('id="attendee-sale-panel"'))
  assert.ok(html.includes('id="rh-attendee-rows"'))
  assert.ok(html.includes('Close sale details'))
  assert.ok(html.includes('sale-row--selected'))
  assert.equal(state.compactSaleLayout, true, 'Narrow screens use the full workspace layer')
  assert.ok(html.includes('workspace-attendees--layer'))
  assert.match(html, /aria-label="Attendees"[^>]*inert/)
  const measuredHeader = { bottom: 122, left: 196 }
  state.attendeeList = {
    closest: () => ({ querySelector: () => ({ getBoundingClientRect: () => measuredHeader }) }),
  }
  state.updateSaleLayout()
  assert.deepEqual(
    state.saleLayerStyle,
    { top: '122px', left: '196px' },
    'The layer begins below the existing header',
  )
  measuredHeader.bottom = 70
  state.updateSaleLayout()
  assert.equal(state.saleLayerStyle.top, '70px', 'Header movement updates the layer position')
  state.compactSaleLayout = false
  const desktopHtml = await renderToString(
    createSSRApp(
      { ...component, setup: () => state },
      { page: 'attendees', overview, eventId: 700001 },
    )
      .use(pinia)
      .use(router),
  )
  assert.ok(
    desktopHtml.indexOf('data-route="attendees"') < desktopHtml.indexOf('id="attendee-sale-panel"'),
    'The list precedes the sale details',
  )
  assert.doesNotMatch(
    desktopHtml,
    /aria-label="Attendees"[^>]*inert/,
    'The desktop list remains interactive',
  )
  assert.doesNotMatch(
    desktopHtml,
    /Filter by ticket type|Filter by arrival status|rh-attendee-search/,
  )
  const group = state.model.orders.value.find((order) => order.guestPlaces > 1)
  assert.ok(group, 'Static sales include a group purchase')
  const preview = state.guestPreview(group)
  assert.equal(preview.total, group.guestPlaces)
  assert.equal(preview.guests.length + preview.remaining, group.guestPlaces)
  assert.ok(desktopHtml.includes('rh-attendee-child-row'))
  assert.ok(desktopHtml.includes('sale-group-start'), 'Group purchases start one outlined card')
  assert.ok(desktopHtml.includes('sale-group-end'), 'The final attendee closes the group card')
  assert.ok(
    desktopHtml.includes('sale-group-spacing'),
    'Purchase groups have a small separating gap',
  )

  const childRows = [
    ...desktopHtml.matchAll(
      /<tr[^>]*class="[^"]*rh-attendee-child-row[^"]*"[^>]*>([\s\S]*?)<\/tr>/g,
    ),
  ]
  assert.ok(childRows.length >= preview.guests.length)
  for (const [, child] of childRows) {
    assert.equal((child.match(/<td\b/g) || []).length, 6, 'Guests use the full table columns')
    assert.ok(child.includes('View attendee'))
    assert.ok(!child.includes('>View sale</a>'))
    assert.ok(
      child.includes('Included in purchase'),
      'Guest rows do not duplicate the buyer payment',
    )
  }

  assert.ok(
    preview.guests.some((guest) => guest.name === 'Unnamed guest'),
    'Missing static guest names are labelled clearly',
  )
  assert.ok(desktopHtml.includes('Unnamed guest'))
  const missingGuests = state.guestPreview({ id: 'outside-current-guest-page', guestPlaces: 4 })
  assert.deepEqual(missingGuests, { total: 4, guests: [], remaining: 4 })
  assert.equal(state.guestPreview({ id: 'single', guestPlaces: 1 }), null)
  state.pageSkeleton = true
  const loadingHtml = await renderToString(
    createSSRApp(
      { ...component, setup: () => state },
      { page: 'attendees', overview, eventId: 700001 },
    )
      .use(pinia)
      .use(router),
  )
  const listHtml = loadingHtml.slice(
    loadingHtml.indexOf('data-route="attendees"'),
    loadingHtml.indexOf('id="attendee-sale-panel"'),
  )
  assert.doesNotMatch(
    listHtml,
    /auth-skeleton/,
    'Loading sale details must leave the existing list and summary visible',
  )
  assert.match(listHtml, /<div style="display:contents;"/)
  assert.match(listHtml, /<tbody[^>]*id="rh-attendee-rows"[^>]*style=""/)
  assert.ok(listHtml.includes('rh-attendee-rows'))
  state.pageSkeleton = false
  let pageJump = false
  let layerJump = false
  const originalGuestLookup = document.getElementById
  document.getElementById = () => ({
    scrollIntoView: () => {
      pageJump = true
    },
    getBoundingClientRect: () => ({ top: 200 }),
  })
  state.salePanel = {
    scrollTop: 40,
    getBoundingClientRect: () => ({ top: 100 }),
    scrollTo: () => {
      layerJump = true
    },
  }
  state.jumpToGuest(state.purchaseGuests[0].id, false)
  assert.equal(pageJump, false, 'Sale guest navigation leaves the page and middle list in place')
  assert.equal(layerJump, true, 'Desktop guest navigation scrolls only sale details')
  state.scrollAttendeePane({ currentTarget: { scrollTop: 120 } })
  assert.equal(state.listPaneScrolled, true, 'Only middle-pane scrolling collapses the title bar')
  assert.equal(
    state.salePanel.scrollTop,
    40,
    'Middle-pane scrolling preserves the sale scroll position',
  )
  state.scrollAttendeePane({ currentTarget: { scrollTop: 0 } })
  assert.equal(state.listPaneScrolled, false)
  state.compactSaleLayout = true
  state.jumpToGuest(state.purchaseGuests[0].id, false)
  assert.equal(layerJump, true, 'The responsive layer retains its own guest navigation')
  document.getElementById = originalGuestLookup
  state.salePanel = null
  state.attendeeList = null
  const listBefore = state.model.orders.value
  const second = state.model.orders.value[1]
  let prevented = false
  state.openPurchase(second, {
    button: 0,
    ctrlKey: true,
    preventDefault: () => {
      prevented = true
    },
  })
  assert.equal(prevented, false, 'Modifier clicks retain normal link behavior')
  assert.equal(navigation, undefined)
  let restoredFocus = false
  state.openPurchase(second, {
    button: 0,
    preventDefault: () => {
      prevented = true
    },
    currentTarget: {
      isConnected: true,
      focus: () => {
        restoredFocus = true
      },
    },
  })
  await navigation
  await nextTick()
  await state.model.loadPurchase(second.id)
  assert.equal(prevented, true)
  assert.equal(router.currentRoute.value.query.view, 'attendees')
  assert.equal(router.currentRoute.value.query.order, second.id)
  assert.equal(state.model.orders.value, listBefore, 'Selecting a sale preserves the list')
  assert.equal(state.salePanelOpen, true)
  const attendee = state.purchaseGuests[0]
  state.openPurchase(
    second,
    {
      button: 0,
      preventDefault() {},
      currentTarget: {
        isConnected: true,
        focus: () => {
          restoredFocus = true
        },
      },
    },
    attendee.id,
  )
  await navigation
  await nextTick()
  assert.equal(router.currentRoute.value.query.guest, attendee.id)
  assert.equal(state.saleRowState(second, attendee.id)['sale-row--selected'], true)
  assert.equal(state.saleRowState(second)['sale-row--related'], true)
  assert.equal(state.saleRowState(second, 'another-attendee')['sale-row--selected'], false)
  assert.equal(state.model.orders.value, listBefore, 'Attendee selection preserves the list')
  await state.model.loadPurchase(second.id, { attendee_id: attendee.id })
  state.pageSkeleton = false
  const attendeeHtml = await renderToString(
    createSSRApp(
      { ...component, setup: () => state },
      { page: 'attendees', overview, eventId: 700001 },
    )
      .use(pinia)
      .use(router),
  )
  const panelHeader = attendeeHtml.match(
    /<header class="attendee-sale-panel__header"[^>]*>([\s\S]*?)<\/header>/,
  )?.[1]
  assert.ok(panelHeader)
  assert.match(
    panelHeader,
    /<p[^>]*>\s*More about /,
    'Attendee context is a paragraph beneath the panel title',
  )
  assert.doesNotMatch(panelHeader, /<h3/)

  state.openPurchase(second, {
    button: 0,
    preventDefault() {},
    currentTarget: {
      isConnected: true,
      focus: () => {
        restoredFocus = true
      },
    },
  })
  await navigation
  await nextTick()
  assert.equal(
    router.currentRoute.value.query.guest,
    undefined,
    'Buyer selection clears the attendee target',
  )
  assert.equal(state.saleRowState(second)['sale-row--selected'], true)
  assert.equal(state.saleRowState(second, attendee.id)['sale-row--related'], true)
  state.salePanelKeys({
    key: 'Escape',
    defaultPrevented: false,
    target: { closest: () => null },
    preventDefault() {},
  })
  await navigation
  await nextTick()
  assert.equal(state.salePanelOpen, false)
  assert.equal(restoredFocus, true, 'Closing returns focus to the selected sale link')
  assert.equal(state.model.orders.value, listBefore, 'Closing preserves the list')
  assert.equal(state.model.purchaseDetail.value, null)
  await new Promise((resolve) => {
    const stop = router.afterEach(() => {
      stop()
      resolve()
    })
    router.back()
  })
  await nextTick()
  assert.equal(state.salePanelOpen, true, 'Back restores the selected sale')
  for (const sale of sales.data) {
    await router.push(`/dashboard/events/700001?view=purchase&order=${sale.order.public_id}`)
    await state.model.loadPurchase(sale.order.public_id)
    await new Promise((resolve) => setTimeout(resolve, 460))
    await nextTick()
    const receipt = await renderToString(
      createSSRApp(
        { ...component, setup: () => state },
        { page: 'purchase', overview, eventId: 700001 },
      )
        .use(pinia)
        .use(router),
    )
    assert.ok(receipt.includes(sale.order.customer_email))
    assert.ok(Array.isArray(state.selectedOrder.products))
  }
  await state.model.loadPurchase('missing-sale')
  assert.ok(state.model.error.value)
  assert.equal(state.model.purchaseDetailLoading.value, false)
  await state.model.loadPurchase(id)
  assert.equal(state.model.error.value, '')
  assert.equal(state.model.purchaseDetail.value.id, id)
  console.log(
    'PASS: responsive sale layer, header positioning, list preservation, selection, close/Escape, focus restoration, modifier clicks, history, payments, guests and retry recovery',
  )
} finally {
  app?.unmount()
  await server.close()
}
