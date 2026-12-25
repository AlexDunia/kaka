import assert from 'node:assert/strict'
const memory = new Map([
  ['rushhour:preview:v1:active', 'true'],
  ['real-session-marker', 'keep'],
])
globalThis.localStorage = {
  get length() {
    return memory.size
  },
  key: (i) => [...memory.keys()][i],
  getItem: (key) => memory.get(key) ?? null,
  setItem: (key, value) => memory.set(key, String(value)),
  removeItem: (key) => memory.delete(key),
}
globalThis.window = { localStorage, sessionStorage: { length: 0, getItem: () => null } }
memory.set('rushhour:static:retired', 'remove')
await import('../src/utils/clearLegacyDemoData.js')
assert.equal(memory.has('rushhour:static:retired'), false)
assert.equal(memory.get('rushhour:preview:v1:active'), 'true')
let networkCalls = 0
globalThis.fetch = () => {
  networkCalls++
  throw new Error('Network disabled for this test')
}
const { default: axios } = await import('axios')
axios.defaults.adapter = () => {
  networkCalls++
  throw new Error('Unexpected network request')
}
const { default: api, ensureCsrfCookie } = await import('../src/api/axios.js')
api.defaults.adapter = axios.defaults.adapter
const { DATA_KEY, STATIC_EVENT_IMAGES, seedData, applyStaticEventArtwork } = await import(
  '../src/demo/data.js'
)
assert.deepEqual(
  seedData().events.map((event) => event.form.coverImage),
  STATIC_EVENT_IMAGES,
)
const savedArtwork = seedData()
savedArtwork.events[0].form.coverImage = '/images/static-event-cover.svg'
savedArtwork.events[1].form.coverImage = 'https://example.test/custom-cover.jpg'
savedArtwork.events[2].form.coverImage = ''
const savedOrders = JSON.stringify(savedArtwork.orders)
applyStaticEventArtwork(savedArtwork)
assert.equal(savedArtwork.events[0].form.coverImage, STATIC_EVENT_IMAGES[0])
assert.equal(savedArtwork.events[1].form.coverImage, 'https://example.test/custom-cover.jpg')
assert.equal(savedArtwork.events[2].form.coverImage, STATIC_EVENT_IMAGES[2])
assert.equal(JSON.stringify(savedArtwork.orders), savedOrders)
savedArtwork.events[0].form.coverImage = ''
applyStaticEventArtwork(savedArtwork)
assert.equal(savedArtwork.events[0].form.coverImage, '', 'The one-time update respects later edits')
const get = async (path, params) => (await api.get(path, { params })).data
const post = async (path, data) => (await api.post(path, data)).data
const patch = async (path, data) => (await api.patch(path, data)).data
await ensureCsrfCookie()
assert.equal((await get('/user')).email, 'tomi@example.test')
const events = await get('/dashboard/events')
assert.equal(events.data.length, 4)
const paid = events.data.find((e) => e.ticket_mode === 'paid' && e.phase === 'upcoming')
const free = events.data.find((e) => e.ticket_mode === 'free')
const eventId = paid.id
const root = `/event-operations/${eventId}`
// An older saved preview receives sample sales once, preserving existing records.
const legacyPreview = JSON.parse(memory.get(DATA_KEY))
legacyPreview.orders = []
legacyPreview.attendees = []
delete legacyPreview.samples_version
memory.set(DATA_KEY, JSON.stringify(legacyPreview))
const sampleSales = await get(`${root}/purchases`, { group_orders: 1 })
assert.ok(sampleSales.data.length > 0)
const sampleId = sampleSales.data[0].order.public_id
const sampleSale = (await get(`${root}/purchases/${sampleId}`)).data
assert.equal(sampleSale.order.public_id, sampleId)
assert.ok(sampleSale.items.data.length > 0)
assert.ok(sampleSale.attendees.data.length > 0)
const seededCount = JSON.parse(memory.get(DATA_KEY)).orders.length
await get(`${root}/purchases`, { group_orders: 1 })
assert.equal(JSON.parse(memory.get(DATA_KEY)).orders.length, seededCount)
await assert.rejects(get(`${root}/purchases/missing-sale`), (e) => e.response.status === 404)
let record = (await get(`/create-event/${eventId}`)).data
assert.ok(record.form.tickets.every((t) => t.inventory))
assert.equal(record.lifecycle_state, 'open')
const originalVersion = record.version
record = (
  await patch(`/create-event/${eventId}`, { version: record.version, venue: 'A new local venue' })
).data
assert.equal(record.form.venue, 'A new local venue')
await assert.rejects(
  patch(`/create-event/${eventId}`, { version: originalVersion, title: 'Stale edit' }),
  (e) => e.response.status === 409,
)
assert.equal((await get(`/create-event/${eventId}`)).data.form.title, paid.title)
await assert.rejects(
  patch(`/create-event/${eventId}`, { version: record.version, title: '' }),
  (e) => e.response.status === 422,
)
await assert.rejects(get('/create-event/42'), (e) => e.response.status === 404)
const draft = (
  await post('/create-event', {
    title: 'A local event',
    tickets: [
      {
        name: 'Entry',
        unitType: 'individual',
        price: 1000,
        units: 20,
        peoplePerUnit: 1,
        visible: true,
      },
    ],
  })
).data
assert.equal(draft.status, 'draft')
assert.ok(Number.isInteger(draft.form.tickets[0].id))
assert.equal(
  (await post(`/create-event/${draft.id}/publish`, { version: draft.version })).data.status,
  'active',
)
const publicResult = await get(`/events/${eventId}`)
const ticket = publicResult.data.ticket_types[0]
const before = (await get(`/dashboard/events/${eventId}/overview`)).data.sales.units_sold
const payload = {
  checkout_token: 'local-checkout-test',
  customer: { first_name: 'Test', last_name: 'Guest', email: 'test@example.test' },
  items: [{ ticket_type_id: ticket.id, quantity: 2 }],
}
const quote = (await post('/checkout/quote', payload)).data
assert.equal(quote.total_minor, ticket.price_minor * 2)
await assert.rejects(
  post('/checkout/quote', { items: [{ ticket_type_id: ticket.id, quantity: 999 }] }),
  (e) => e.response.status === 422,
)
const order = (await post('/checkout/initialize', payload)).data.order
assert.equal(order.status, 'paid')
assert.equal(order.items[0].tickets.length, 2)
assert.equal((await post('/checkout/initialize', payload)).data.order.public_id, order.public_id)
assert.equal((await get(`/dashboard/events/${eventId}/overview`)).data.sales.units_sold, before + 2)
assert.equal((await get(`/checkout/orders/${order.public_id}`)).data.public_id, order.public_id)
const buyers = await get('/buyer/orders')
assert.ok(buyers.data.every((o) => o.id && o.event_name && Number.isInteger(o.amount_minor)))
const guestPage = await get(`${root}/attendees`, { per_page: 2 })
assert.equal(guestPage.data.length, 2)
assert.ok(guestPage.total > 2)
const guest = guestPage.data[0]
assert.equal(
  (
    await patch(`${root}/attendees/${guest.id}`, {
      answers: { name: 'Updated preview guest', email: guest.email },
      version: guest.lock_version,
    })
  ).data.name,
  'Updated preview guest',
)
assert.ok(Array.isArray((await get(`${root}/purchase-sources`, { kind: 'discount' })).data))
assert.equal((await get(`${root}/purchases`, { ticket_type_id: -1 })).total, 0)
assert.equal((await get(`${root}/attendees`, { ticket_type_id: -1 })).total, 0)
assert.equal((await get(`${root}/earnings`, { ticket_type_id: -1 })).data.retained_product_units, 0)
const { getStaticPreferences, saveStaticPreferences } = await import('../src/demo/adapter.js')
saveStaticPreferences('test-drafts', [{ subject: 'A saved local message' }])
assert.equal(getStaticPreferences('test-drafts', [])[0].subject, 'A saved local message')
const admission = (await get(`${root}/admission`)).data
const movement = {
  token: order.items[0].tickets[0].token,
  entrance_id: admission.entrances[0].id,
  direction: 'in',
  count: 1,
  request_key: 'local-scan-test',
}
assert.equal((await post(`${root}/admission/lookup`, movement)).data.remaining_first_entries, 1)
assert.equal((await post(`${root}/admission/movements`, movement)).data.outcome, 'recorded')
assert.equal((await post(`${root}/admission/movements`, movement)).data.outcome, 'recorded')
assert.equal((await get(`${root}/admission/history`)).data.length, 1)
await assert.rejects(
  post(`${root}/admission/movements`, { ...movement, request_key: 'another-scan' }),
  (e) => e.response.status === 422,
)
await assert.rejects(
  post(`${root}/admission/lookup`, { ...movement, token: 'real-or-invalid-token' }),
  (e) => e.response.status === 422,
)
const offer = (
  await post(`${root}/discounts`, {
    code: 'LOCAL20',
    name: 'Preview discount',
    type: 'percentage',
    value: 20,
    usage_limit: 10,
    active: true,
  })
).data
assert.equal(
  (await post('/checkout/quote', { ...payload, discount: { event_id: eventId, code: offer.code } }))
    .data.total_minor,
  quote.total_minor * 0.8,
)
await assert.rejects(
  post(`${root}/discounts`, { ...offer, id: undefined }),
  (e) => e.response.status === 422,
)
const promoter = (await post(`${root}/promoters`, { name: 'Local promoter' })).data
const report = (await get(`${root}/promoters/${promoter.id}/report`)).data
assert.ok(report.link.by_currency && report.discount.by_currency && report.combined.by_currency)
await post(`/dashboard/events/${eventId}/share-links`, {
  label: 'My preview link',
  promoter_id: promoter.id,
})
assert.ok(
  (await get(`/dashboard/events/${eventId}/share-links`)).data.some(
    (l) => l.label === 'My preview link',
  ),
)
const purchase = (await get(`${root}/purchases/${order.public_id}`)).data
assert.equal(purchase.attendees.total, 2)
assert.equal(purchase.items.data[0].unit_price_minor, ticket.price_minor)
const refundPayload = {
  request_key: 'local-refund-test',
  order_item_ids: [order.items[0].id],
  reason: 'Testing local refund',
}
const refund = (await post(`${root}/orders/${order.public_id}/refunds`, refundPayload)).data
assert.equal(refund.amount_minor, order.total_minor)
assert.equal(
  (await post(`${root}/orders/${order.public_id}/refunds`, refundPayload)).data.public_id,
  refund.public_id,
)
assert.equal((await get(`${root}/refunds`)).total, 1)
const registration = (
  await post(`/events/${free.id}/registrations`, {
    checkout_token: 'free-preview-test',
    quantity: 2,
    customer: payload.customer,
  })
).data
assert.equal(registration.status, 'registered')
assert.equal(
  (
    await post(`/events/${free.id}/registrations`, {
      checkout_token: 'free-preview-test',
      quantity: 2,
      customer: payload.customer,
    })
  ).data.public_id,
  registration.public_id,
)
assert.equal((await get('/organizer/notifications/unread-count')).data.unread_count, 1)
await post('/organizer/notifications/read-all', { event_id: eventId })
assert.equal((await get('/organizer/notifications/unread-count')).data.unread_count, 0)
await assert.rejects(
  post('/seller/payout-accounts', { bank_code: '058', account_number: '12' }),
  (e) => e.response.status === 422,
)
await post('/seller/payout-accounts', { bank_code: '058', account_number: '0123456789' })
assert.equal((await get('/seller/payout-accounts')).total, 1)
const exportFile = (await api.get(`${root}/attendees/export`, { responseType: 'blob' })).data
assert.ok(exportFile instanceof Blob)
assert.match(await exportFile.text(), /Updated preview guest/)
await assert.rejects(post('/unknown-preview-action', {}), (e) => e.response.status === 501)
const storedSet = localStorage.setItem
localStorage.setItem = () => {
  throw new Error('Quota exceeded')
}
await assert.rejects(
  patch(`/create-event/${eventId}`, { version: record.version, venue: 'Unsaved venue' }),
  (e) => e.response.status === 507,
)
localStorage.setItem = storedSet
assert.equal((await get(`/create-event/${eventId}`)).data.form.venue, 'A new local venue')
const saved = memory.get(DATA_KEY)
memory.set(DATA_KEY, '{broken')
await assert.rejects(get('/dashboard/events'), (e) => e.response.status === 409)
memory.set(DATA_KEY, saved)
localStorage.removeItem('rushhour:preview:v1:active')
assert.equal(
  (await get('/user')).email,
  'tomi@example.test',
  'An open preview tab must never switch its transport to real requests',
)
assert.equal(memory.get('real-session-marker'), 'keep')
assert.equal(networkCalls, 0)
assert.ok(JSON.parse(memory.get(DATA_KEY)).events.some((e) => e.id === draft.id))
console.log(
  'Static mode: login profile, event CRUD, validation/conflicts, pagination, checkout retry, registration, admission retry, discounts, promoters, share links, refunds, notifications, payouts, export, corruption recovery and network isolation passed.',
)
