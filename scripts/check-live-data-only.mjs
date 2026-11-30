import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

class Storage {
  values = new Map()
  get length() {
    return this.values.size
  }
  key(index) {
    return [...this.values.keys()][index] ?? null
  }
  getItem(key) {
    return this.values.get(key) ?? null
  }
  setItem(key, value) {
    this.values.set(key, String(value))
  }
  removeItem(key) {
    this.values.delete(key)
  }
}
const source = (
  await readFile(new URL('../src/utils/clearLegacyDemoData.js', import.meta.url), 'utf8')
).replace('export function', 'function')
const localStorage = new Storage(),
  sessionStorage = new Storage()
for (const storage of [localStorage, sessionStorage]) {
  storage.setItem('rushhour:static-preview:v1', 'true')
  storage.setItem('rushhour:static-events:v1', '[{"id":900001}]')
  storage.setItem('rushhour:static:checkoutActiveOrder', '{"orderId":"demo"}')
  storage.setItem('rushhour:event-workspace:900001:guests', '[{"name":"Sample"}]')
  storage.setItem('rushhour-profile-follows', '["sample"]')
  storage.setItem('checkoutActiveOrder', '{"orderId":"real-order"}')
  storage.setItem('checkoutOrderToken:real-order', 'real-token')
  storage.setItem('theme', 'dark')
}
localStorage.setItem('user', '{"id":4,"name":"Real organiser"}')
sessionStorage.setItem('user', '{"id":"static-organiser"}')
sessionStorage.setItem(
  'cartItems',
  JSON.stringify([
    { eventId: 900001, ticketId: 990001, demo: true },
    { eventId: 900002, ticketId: 991001 },
    { eventId: 10, ticketId: 20, quantity: 2 },
  ]),
)
sessionStorage.setItem('checkoutAttemptToken', 'stale-cart-attempt')
const context = vm.createContext({ window: { localStorage, sessionStorage } })
vm.runInContext(source, context)
vm.runInContext('clearLegacyDemoData()', context)
for (const storage of [localStorage, sessionStorage]) {
  assert.equal(storage.getItem('rushhour:static-preview:v1'), null)
  assert.equal(storage.getItem('rushhour:static-events:v1'), null)
  assert.equal(storage.getItem('rushhour:static:checkoutActiveOrder'), null)
  assert.equal(storage.getItem('rushhour:event-workspace:900001:guests'), null)
  assert.equal(storage.getItem('rushhour-profile-follows'), null)
  assert.equal(storage.getItem('theme'), 'dark')
  assert.equal(storage.getItem('checkoutOrderToken:real-order'), 'real-token')
  assert.equal(storage.getItem('checkoutActiveOrder'), '{"orderId":"real-order"}')
}
assert.equal(JSON.parse(localStorage.getItem('user')).id, 4)
assert.equal(sessionStorage.getItem('user'), null)
assert.deepEqual(JSON.parse(sessionStorage.getItem('cartItems')), [
  { eventId: 10, ticketId: 20, quantity: 2 },
])
assert.equal(sessionStorage.getItem('checkoutAttemptToken'), null)
assert.doesNotThrow(() =>
  vm.runInNewContext(source, {
    window: {
      get localStorage() {
        throw new Error('Storage disabled')
      },
      get sessionStorage() {
        throw new Error('Storage disabled')
      },
    },
  }),
)
console.log(
  'PASS: demo cleanup, repeated cleanup, real account/order preservation, mixed carts, and disabled storage',
)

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
try {
  const { default: api } = await server.ssrLoadModule('/src/api/axios.js')
  const { default: events } = await server.ssrLoadModule('/src/services/eventService.js')
  const { getPublicEvents } = await server.ssrLoadModule('/src/services/publicCatalog.js')
  const { getDashboardEventsPage, getDashboardOverview } = await server.ssrLoadModule(
    '/src/services/dashboardService.js',
  )
  const requests = []
  api.defaults.adapter = async (config) => {
    requests.push(config)
    assert.equal(config.withCredentials, true)
    assert.equal(config.withXSRFToken, true)
    return {
      config,
      status: 200,
      statusText: 'OK',
      headers: {},
      data:
        config.url === '/events'
          ? { data: [], meta: { total: 0, last_page: 1 } }
          : { data: { id: 7 } },
    }
  }
  assert.deepEqual((await getPublicEvents()).events, [])
  await events.getEventById(900001)
  await getDashboardEventsPage()
  await getDashboardOverview(7)
  assert.deepEqual(
    requests.map((request) => request.url),
    ['/events', '/events/900001', '/dashboard/events', '/dashboard/events/7/overview'],
  )
  const beforeInvalid = requests.length
  await assert.rejects(events.getEventById('invalid'))
  assert.equal(requests.length, beforeInvalid)
  api.defaults.adapter = async () => {
    throw Object.assign(new Error('Unavailable'), { response: { status: 503 } })
  }
  await assert.rejects(getPublicEvents())
  await assert.rejects(getDashboardEventsPage())
  await assert.rejects(events.getEventById(900001))
  console.log(
    'PASS: public and account services use authenticated API transport; empty responses and outages never fall back to sample records',
  )
} finally {
  await server.close()
}
