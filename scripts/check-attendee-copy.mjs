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
  const { default: api } = await server.ssrLoadModule('/src/api/axios.js')
  // Hold setup-time reads; every scenario supplies a deterministic server snapshot below.
  api.get = () => new Promise(() => {})
  const { default: Attendees } = await server.ssrLoadModule(
    '/src/components/event-workspace/WorkspaceAttendees.vue',
  )
  const { visitDate } = await server.ssrLoadModule(
    '/src/components/event-workspace/attendeeFormat.js',
  )
  const purchased = '2026-11-30T16:10:27.000000Z'
  const guest = (id, entries = 0, inside = false) => ({
    id: String(id),
    attendeeId: id,
    ticketPublicId: `TICKET-${id}`,
    name: `Guest ${id}`,
    originalName: `Guest ${id}`,
    email: `guest${id}@example.com`,
    type: 'General admission',
    orderItemId: 10,
    entries,
    inside,
    schema: [],
    purchased,
  })
  const order = {
    id: 'ORDER-1',
    buyer: 'Sample buyer',
    email: 'buyer@example.com',
    purchased,
    payment: 'pending',
    quantity: 2,
    people: 2,
    itemIds: [10],
    ticketIds: ['1', '2'],
    amountMinor: 10000,
    currency: 'NGN',
    lines: [{ id: 10, ticket_name: 'General admission', quantity: 2, line_total_minor: 10000 }],
  }
  async function capture({
    page = 'attendees',
    query = '',
    free = false,
    context,
    seed = () => {},
  } = {}) {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/:pathMatch(.*)*', component: { render: () => null } }],
    })
    await router.push(`/dashboard/events/31?view=${page}${query}`)
    let state
    const app = createSSRApp(Attendees, {
      page,
      context,
      eventId: 31,
      overview: {
        event: { id: 31, ticket_mode: free ? 'free' : 'paid', timezone: 'Africa/Lagos' },
      },
    })
    app.use(createPinia()).use(router)
    app.mixin({
      created() {
        if (this.$.type.__name !== Attendees.__name) return
        state = this.$.setupState
        state.model.purchaseDetailLoading.value = false
        state.model.historyLoading.value = false
        state.pageSkeleton = false
        seed(state)
      },
    })
    const html = (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ')
    return { html, state }
  }
  const seedList = (state) => {
    state.model.orders.value = [
      {
        ...order,
        payment: 'paid',
        arrivedGuests: 2,
        guestPlaces: 2,
        amountPaidMinor: 10000,
        products: [
          {
            quantity: 2,
            ticket_name: 'General admission',
            unit_type: 'individual',
            people_per_unit: 1,
          },
        ],
      },
    ]
    state.model.salesSummary.value = { sales: 40, guests: 1818, arrived: 120 }
    state.model.guests.value = [guest(1, 1, true), guest(2, 1, false)]
    state.model.attendeePage.value.total = 18
  }
  const list = await capture({ seed: seedList })
  assert.match(list.html, /Discount codes/)
  assert.match(list.html, /Ticket sales/)
  assert.match(list.html, /You&#39;re expecting/)
  assert.match(list.html, /All 2 arrived/)
  assert.match(list.html, /Sales and guests match your filters/)
  assert.match(list.html, /30 Nov 2026<\/strong>\s*<small[^>]*>5:10 PM/)
  assert.match(list.html, /View sale/)
  assert.match(list.html, /1,818/)
  assert.match(list.html, /120/)
  assert.match(list.html, /Out of 1,818 guests/)
  assert.match(list.html, /Amount paid/)
  assert.equal(list.state.listFilters().sales_only, 1)
  assert.equal(list.state.model.guestState(1), 'Checked in')
  assert.equal(list.state.model.guestState(2), 'Checked out')
  assert.doesNotMatch(list.html, /loaded guest records|Guest records|Update guest|2026-11-30T16/)
  const discount = await capture({ query: '&source=discount', seed: seedList })
  assert.match(discount.html, /Ticket sales/)
  assert.doesNotMatch(discount.html, /Guests with discounted tickets/)
  const attributed = await capture({
    query: '&source=discount&code=FRIENDS15',
    seed: (state) => {
      seedList(state)
      state.model.orders.value[0] = {
        ...order,
        discount: { code: 'FRIENDS15', partner: 'Ada', partner_is_historical: true },
      }
      state.sourceChoicesLoading = false
      state.sourceChoices = [
        { id: 1, code: 'FRIENDS15', partner: 'Ada', status: 'available' },
        { id: 2, code: 'OLD10', status: 'paused' },
      ]
      state.sourceChoicePage = 1
      state.sourceChoiceLastPage = 2
    },
  })
  assert.match(attributed.html, /data-label="Discount code"[^>]*><strong[^>]*>FRIENDS15<\/strong>/)
  assert.match(attributed.html, /Creator: Ada/)
  assert.match(attributed.html, /OLD10 \(paused\)/)
  assert.match(attributed.html, /rh-source-unavailable/)
  assert.match(attributed.html, /Load more filters/)
  assert.equal(attributed.state.listFilters().code, 'FRIENDS15')
  const linked = await capture({
    query: '&source=social&channel=wa',
    seed: (state) => {
      seedList(state)
      state.model.orders.value[0] = {
        ...order,
        socialSources: [{ code: 'wa', label: 'WhatsApp friends' }],
      }
    },
  })
  assert.match(
    linked.html,
    /data-label="Sharing link"[^>]*><strong[^>]*>WhatsApp friends<\/strong>/,
  )
  assert.equal(linked.state.listFilters().channel, 'wa')
  const social = await capture({
    query: '&source=social',
    seed: (state) => {
      state.model.attendeePage.value.total = 5
    },
  })
  assert.match(social.html, /Ticket sales/)
  assert.match(social.html, /You&#39;re expecting/)
  assert.equal(social.state.salesSummary, null)
  assert.match(social.html, /Not available/, 'Missing summary is never a zero')
  assert.match(social.html, /No sales through your links to show/)
  const empty = await capture()
  assert.match(empty.html, /No ticket sales to show/)
  assert.match(empty.html, /You don&#39;t have any guests yet/)
  const failed = await capture({
    seed: (state) => {
      state.model.error.value = 'We couldn’t load your guest list. Please try again.'
    },
  })
  assert.match(failed.html, /We couldn’t load your guest list/)
  assert.doesNotMatch(failed.html, /No ticket purchases to show|You don&#39;t have any guests yet/)
  const searched = await capture({
    seed: (state) => {
      state.search = 'Nobody'
    },
  })
  assert.match(searched.html, /We couldn&#39;t find anyone matching your search/)
  const free = await capture({ free: true })
  assert.match(free.html, /All registrations/)
  assert.match(free.html, /No registrations to show/)
  const receipt = await capture({
    page: 'purchase',
    query: '&order=ORDER-1',
    seed: (state) => {
      state.model.purchaseDetail.value = order
      state.model.purchaseGuestPage.value.total = 2
      // The model exposes purchase guests through ticketsFor, not the general guest page.
      state.model.ticketsFor = () => [guest(1)]
      state.model.findGuest = () => guest(1)
    },
  })
  assert.match(receipt.html, /Sale details/)
  assert.match(receipt.html, /Order number/)
  assert.match(receipt.html, /For your event/)
  assert.match(receipt.html, /Pending/)
  assert.match(receipt.html, /Edit guest details/)
  assert.match(receipt.html, /Ticket number/)
  const door = await capture({
    page: 'purchase',
    context: 'door',
    query: '&order=ORDER-1&guest=2&doorGuest=2',
    seed: (state) => {
      state.model.purchaseDetail.value = order
      state.model.ticketsFor = () => [guest(1), guest(2)]
    },
  })
  assert.match(door.html, /More about Guest 2/)
  assert.match(door.html, /rh-door-guest/)
  assert.match(door.html, /Has Guest 2 arrived/)
  assert.doesNotMatch(
    door.html,
    /More about Guest 1|Purchase receipt|rh28-purchase-hero|rh-booking-items|rh-v21-sticky/,
  )
  assert.doesNotMatch(receipt.html, /loaded history|Update guest details|Inside now/)
  const history = await capture({
    page: 'checkin',
    query: '&ticket=TICKET-1&history=1',
    seed: (state) => {
      state.model.guests.value = [guest(1)]
      state.model.movements.value = [
        { id: 'TICKET-1', kind: 'in', count: 1, at: purchased, entrance: 'Main door' },
      ]
    },
  })
  assert.match(history.html, /Checked in: 1 guest/)
  assert.match(history.html, /30 Nov 2026 5:10 PM/)
  assert.doesNotMatch(history.html, /admission\(s\)|2026-11-30T16/)
  assert.equal(visitDate(purchased, 'Africa/Lagos', true), '5:10 PM')
  assert.equal(visitDate(purchased, 'UTC', true), '4:10 PM')
  assert.equal(visitDate('invalid'), 'Time not recorded')
  const { saleArrival, saleProducts, saleAmount } = await server.ssrLoadModule(
    '/src/components/event-workspace/attendeeFormat.js',
  )
  assert.equal(saleArrival(0, 1), 'Yet to arrive')
  assert.equal(saleArrival(1, 1), 'Arrived')
  assert.equal(saleArrival(0, 5), '0 of 5 arrived')
  assert.equal(saleArrival(3, 5), '3 of 5 arrived')
  assert.equal(saleArrival(5, 5), 'All 5 arrived')
  assert.equal(saleArrival(null, null), 'Not available')
  const products = saleProducts({
    products: [
      { quantity: 2, unit_type: 'table', people_per_unit: 10, ticket_name: 'Gold' },
      { quantity: 1, unit_type: 'individual', people_per_unit: 1, ticket_name: 'VIP' },
    ],
  })
  assert.equal(products[0].quantity, '2 tables of 10')
  assert.match(products[0].description, /20 guests/)
  assert.equal(products[1].quantity, '1 ticket')
  assert.equal(saleAmount({ amountPaidMinor: null, currency: 'NGN' }), 'Not available')
  assert.match(saleAmount({ amountPaidMinor: 2500000, currency: 'NGN' }), /25,000/)
  const copy = await server.ssrLoadModule('/src/components/event-workspace/saleDetailsCopy.js')
  const sale = {
    buyer: 'Test Buyer',
    buyerFirstName: 'Test',
    payment: 'paid',
    people: 5,
    quantity: 5,
  }
  assert.equal(copy.saleDescription(sale), 'Test Buyer bought tickets for 5 guests.')
  assert.doesNotMatch(copy.saleDescription(sale), /themselves|companion/)
  assert.match(copy.saleDescription({ ...sale, complimentary: true }), /booked tickets/)
  assert.match(copy.saleDescription({ ...sale, payment: 'pending_payment' }), /requested tickets/)
  assert.equal(
    copy.saleDescription({
      ...sale,
      buyer: 'Example Company',
      people: 20,
      quantity: 2,
      products: [{ unit_type: 'table' }],
    }),
    'Example Company booked 2 tables for 20 guests.',
  )
  assert.equal(copy.guestName({ id: '70', guest_number: 31, originalName: null }), 'Guest 31')
  assert.equal(
    copy.guestName({ id: '70', guest_number: 31, originalName: 'Named guest' }),
    'Named guest',
  )
  assert.equal(copy.guestArrival({ entries: 0, inside: false }), 'Not yet')
  assert.equal(copy.guestArrival({ entries: 1, inside: true }), 'Arrived')
  assert.equal(copy.guestArrival({ entries: 1, inside: false }), 'Checked out')
  assert.equal(copy.guestArrival({ entries: 2, inside: true }), 'Arrived')
  assert.equal(
    copy.guestArrival({ entries: 2, inside: true, last_check_out_at: purchased }),
    'Back at your event',
  )
  assert.equal(copy.guestArrival({}), 'Not available')
  const requests = []
  api.get = (url, config) =>
    new Promise((resolve, reject) => requests.push({ url, config, resolve, reject }))
  const olderChoices = attributed.state.loadSourceChoices(1)
  const newerChoices = attributed.state.loadSourceChoices(2)
  assert.match(requests[0].url, /purchase-sources$/)
  assert.equal(requests[0].config.params.kind, 'discount')
  requests[1].resolve({
    data: { data: [{ id: 3, code: 'LATEST' }], current_page: 2, last_page: 2 },
  })
  await newerChoices
  requests[0].resolve({ data: { data: [{ id: 4, code: 'STALE' }], current_page: 1, last_page: 2 } })
  await olderChoices
  assert.equal(attributed.state.sourceChoicePage, 2)
  assert.equal(
    attributed.state.sourceChoices.some((choice) => choice.code === 'STALE'),
    false,
  )
  const failedChoices = attributed.state.loadSourceChoices(1)
  requests[2].reject(Object.assign(new Error('Unavailable'), { response: { status: 503 } }))
  await failedChoices
  assert.ok(attributed.state.sourceChoicesError)
  assert.equal(attributed.state.sourceChoicesLoading, false)
  const retryChoices = attributed.state.loadSourceChoices(1)
  requests[3].resolve({ data: { data: [{ id: 5, code: 'RETRY' }], current_page: 1, last_page: 1 } })
  await retryChoices
  assert.equal(attributed.state.sourceChoicesError, '')
  assert.equal(attributed.state.sourceChoices[0].code, 'RETRY')
  console.log(
    'PASS: attendee sales copy, server totals, amounts, empty/search/error states, receipts, source filters, retries and event-local dates',
  )
} finally {
  await server.close()
}
