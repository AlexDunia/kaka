import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { createRenderer, h } from 'vue'
import { createPinia } from 'pinia'
import { createServer } from 'vite'

const server = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true, include: [] },
  resolve: {
    preserveSymlinks: true,
    alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) },
  },
  server: { middlewareMode: true },
  appType: 'custom',
})
const listeners = new Map()
globalThis.localStorage = { setItem() {}, removeItem() {} }
globalThis.window = {
  location: new URL('http://localhost:5174/'),
  addEventListener: (name, fn) => listeners.set(name, fn),
  removeEventListener() {},
}
globalThis.document = {
  visibilityState: 'visible',
  addEventListener() {},
  removeEventListener() {},
}
globalThis.BroadcastChannel = undefined
const renderer = createRenderer({
  createElement: () => ({ children: [] }),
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
  const { default: api } = await server.ssrLoadModule('/src/api/axios.js')
  const { useAuthStore } = await server.ssrLoadModule('/src/stores/auth.js')
  const { useLiveWorkspaceAttendees } = await server.ssrLoadModule(
    '/src/components/event-workspace/liveAttendeesModel.js',
  )
  const pinia = createPinia()
  const auth = useAuthStore(pinia)
  auth.user = { id: 1 }
  auth.initialized = true
  let release,
    calls = 0,
    contextRequest
  const deferContext = () => {
    contextRequest = new Promise((resolve, reject) => {
      release = { resolve, reject }
    })
  }
  deferContext()
  api.get = async (url) => {
    calls++
    if (url.endsWith('/admission')) return contextRequest
    return { data: { data: [], current_page: 1, last_page: 1, total: 0 } }
  }
  const contextResponse = { data: { data: { role: 'owner', entrances: [] } } }
  let model
  app = renderer.createApp({
    setup() {
      model = useLiveWorkspaceAttendees(30, 'paid')
      return () => h('div')
    },
  })
  app.use(pinia)
  app.mount({ children: [] })
  assert.equal(model.loading.value, true, 'Initial load is visible')
  release.resolve(contextResponse)
  await model.refresh()
  assert.equal(model.loading.value, false)
  assert.equal(model.orders.value.length, 0, 'An empty successful response is ready')

  const originalGet = api.get
  const filteredRequests = []
  api.get = async (url, config) => {
    filteredRequests.push({ url, params: config?.params })
    return { data: { data: [], current_page: 1, last_page: 2, total: 40 } }
  }
  await model.setListFilters({ source: 'discount', code: 'SAVE10' })
  await model.loadPurchases({ page: 2 })
  assert.equal(filteredRequests.at(-1).params.source, 'discount')
  assert.equal(filteredRequests.at(-1).params.code, 'SAVE10')
  assert.equal(filteredRequests.at(-1).params.page, 2)
  await model.setListFilters({ source: 'social', channel: 'wa' })
  assert.equal(
    filteredRequests.at(-1).params.code,
    undefined,
    'Changing source clears the old code',
  )
  api.get = async () => ({
    data: {
      data: [
        {
          id: 1,
          order_id: 1,
          quantity: 1,
          people_per_unit: 1,
          line_total_minor: 10000,
          currency: 'NGN',
          order: { public_id: 'ATTRIBUTED', status: 'paid' },
          attribution: {
            discount: { code: 'SAVE10', partner: 'Ada' },
            social: { code: 'wa', label: 'Friends' },
          },
        },
        {
          id: 2,
          order_id: 1,
          quantity: 1,
          people_per_unit: 1,
          line_total_minor: 10000,
          currency: 'NGN',
          order: { public_id: 'ATTRIBUTED', status: 'paid' },
          attribution: {
            discount: { code: 'SAVE10', partner: 'Ada' },
            social: { code: 'ig', label: 'Instagram' },
          },
        },
      ],
      current_page: 1,
      last_page: 1,
      total: 2,
    },
  })
  await model.loadPurchases()
  assert.equal(model.orders.value[0].discount.code, 'SAVE10')
  assert.equal(model.orders.value[0].discount.partner, 'Ada')
  assert.deepEqual(
    model.orders.value[0].socialSources.map((source) => source.code),
    ['wa', 'ig'],
  )
  api.get = async (url, config) => {
    assert.equal(config.params.group_orders, 1)
    return {
      data: {
        data: [
          {
            id: 3,
            summary: true,
            order_id: 2,
            quantity: 2,
            people: 9,
            total_minor: 12345,
            line_total_minor: 20000,
            discount_minor: 2000,
            arrived_guests: 8,
            guest_places: 9,
            ticket_names: 'Table,Single ticket',
            currency: 'NGN',
            order: { public_id: 'COMPLETE', status: 'paid' },
          },
        ],
        current_page: 1,
        last_page: 1,
        total: 1,
      },
    }
  }
  await model.loadPurchases()
  assert.equal(model.orders.value[0].amountMinor, 12345, 'Use the complete server total')
  assert.equal(model.orders.value[0].quantity, 2)
  assert.equal(model.orders.value[0].people, 9)
  assert.equal(
    model.orders.value[0].arrivedGuests,
    8,
    'Arrival counts do not depend on guest pagination',
  )
  assert.equal(model.orders.value[0].guestPlaces, 9)
  const detailRequests = []
  api.get = () => new Promise((resolve, reject) => detailRequests.push({ resolve, reject }))
  const receipt = (id) => ({
    data: {
      data: {
        order: { public_id: id, status: 'paid', currency: 'NGN', customer_first_name: 'Sample' },
        totals: {
          total_minor: 9000,
          subtotal_minor: 10000,
          discount_minor: 1000,
          refunded_minor: 0,
          quantity: 2,
          people: 2,
        },
        items: { data: [], current_page: 1, last_page: 1, total: 0 },
        attendees: { data: [], current_page: 1, last_page: 1, total: 0 },
        discount: { id: 1, code: 'SAVE10' },
      },
    },
  })
  const oldDetail = model.loadPurchase('OLD')
  const newDetail = model.loadPurchase('NEW')
  detailRequests[1].resolve(receipt('NEW'))
  await newDetail
  detailRequests[0].resolve(receipt('OLD'))
  await oldDetail
  assert.equal(
    model.purchaseDetail.value.id,
    'NEW',
    'Late responses cannot replace another booking',
  )
  assert.equal(
    model.purchaseDetail.value.amountMinor,
    9000,
    'Receipt uses the server total after savings',
  )
  const invalidDetail = model.loadPurchase('MISSING')
  detailRequests[2].reject(Object.assign(new Error('Missing'), { response: { status: 404 } }))
  await invalidDetail
  assert.equal(model.purchaseDetailLoading.value, false)
  assert.ok(model.error.value)
  model.leavePurchase()
  assert.equal(model.purchaseDetail.value, null)
  api.get = originalGet
  for (const [method, flag] of [
    ['loadAttendees', 'attendeesLoading'],
    ['loadPurchases', 'purchasesLoading'],
    ['loadHistory', 'historyLoading'],
  ]) {
    const requests = []
    api.get = () => new Promise((resolve, reject) => requests.push({ resolve, reject }))
    const older = model[method]({ page: 1, q: 'older' })
    const newer = model[method]({ page: 1, q: 'newer' })
    assert.equal(model[flag].value, true, `${method} shows foreground loading`)
    requests[0].resolve({ data: { data: [], current_page: 1, last_page: 1, total: 0 } })
    await older
    assert.equal(model[flag].value, true, 'An old response cannot hide a newer request')
    requests[1].resolve({ data: { data: [], current_page: 1, last_page: 1, total: 0 } })
    await newer
    assert.equal(model[flag].value, false)
    const invalid = model[method]({ page: -1 })
    requests[2].reject(Object.assign(new Error('Invalid request'), { response: { status: 422 } }))
    await invalid
    assert.equal(model[flag].value, false, 'Validation failure releases the skeleton')
    const background = model[method]({ page: 1 }, { background: true })
    assert.equal(model[flag].value, false, 'Background refresh never replaces visible records')
    requests[3].resolve({ data: { data: [], current_page: 1, last_page: 1, total: 0 } })
    await background
  }
  api.get = originalGet

  deferContext()
  listeners.get('focus')()
  assert.equal(model.loading.value, false, 'Background refresh does not display initial loading')
  const before = calls
  const pending = model.refresh({ background: true })
  assert.equal(calls, before, 'Overlapping refresh requests are deduplicated')
  release.resolve(contextResponse)
  await pending

  deferContext()
  const failed = model.refresh({ background: true })
  release.reject(Object.assign(new Error('Unavailable'), { response: { status: 503 } }))
  await failed
  assert.equal(model.loading.value, false)
  assert.ok(model.error.value, 'Background failures remain visible')
  deferContext()
  const retry = model.retry()
  assert.equal(model.loading.value, true, 'Explicit retry shows progress')
  release.resolve(contextResponse)
  await retry
  assert.equal(model.error.value, '')
  assert.equal(model.loading.value, false)

  deferContext()
  const forbidden = model.refresh({ background: true })
  release.reject(Object.assign(new Error('Forbidden'), { response: { status: 403 } }))
  await forbidden
  assert.equal(model.context.value, null, 'Access loss clears private records')
  for (const flag of ['attendeesLoading', 'purchasesLoading', 'historyLoading'])
    assert.equal(model[flag].value, false)
  assert.ok(model.error.value)
  assert.equal(model.loading.value, false)
  console.log(
    'PASS: initial empty load, background refresh, request deduplication, failure, retry recovery, and access loss',
  )
} finally {
  app?.unmount()
  await server.close()
}
