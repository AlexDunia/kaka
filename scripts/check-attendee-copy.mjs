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
        seed(state)
      },
    })
    const html = (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ')
    return { html, state }
  }
  const seedList = (state) => {
    state.model.orders.value = [order]
    state.model.guests.value = [guest(1, 1, true), guest(2, 1, false)]
    state.model.attendeePage.value.total = 18
  }
  const list = await capture({ seed: seedList })
  assert.match(list.html, /Discount codes/)
  assert.match(list.html, /Ticket purchases/)
  assert.match(list.html, /Your guests/)
  assert.match(list.html, /2 of 2 arrived/)
  assert.match(list.html, /Purchase and arrival counts cover this page/)
  assert.match(list.html, /30 Nov 2026 · 5:10 PM/)
  assert.match(list.html, /View purchase/)
  assert.equal(list.state.model.guestState(1), 'Checked in')
  assert.equal(list.state.model.guestState(2), 'Checked out')
  assert.doesNotMatch(list.html, /loaded guest records|Guest records|Update guest|2026-11-30T16/)
  const discount = await capture({ query: '&source=discount', seed: seedList })
  assert.match(discount.html, /Purchases with a discount/)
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
  assert.match(linked.html, /data-label="Social link"[^>]*><strong[^>]*>WhatsApp friends<\/strong>/)
  assert.equal(linked.state.listFilters().channel, 'wa')
  const social = await capture({
    query: '&source=social',
    seed: (state) => {
      state.model.attendeePage.value.total = 5
    },
  })
  assert.match(social.html, /Purchases through your links/)
  assert.match(social.html, /Guests from your links/)
  assert.equal(social.state.arrived, 0)
  assert.equal(social.state.shownTickets.length, 0, 'Copy does not invent an arrival denominator')
  assert.match(social.html, /No purchases through your links to show/)
  const empty = await capture()
  assert.match(empty.html, /No ticket purchases to show/)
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
  assert.match(receipt.html, /Purchase details/)
  assert.match(receipt.html, /Order number/)
  assert.match(receipt.html, /Order total for this event/)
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
  assert.match(door.html, /Guest 2’s details/)
  assert.match(door.html, /rh-door-guest/)
  assert.match(door.html, /Check-in status/)
  assert.doesNotMatch(
    door.html,
    /Guest 1’s details|Purchase receipt|rh28-purchase-hero|rh-booking-items|rh-v21-sticky/,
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
    'PASS: attendee source copy, partial counts, empty/search/error states, receipts, guest details, attendance labels, and event-local dates',
  )
} finally {
  await server.close()
}
