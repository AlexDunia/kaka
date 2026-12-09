import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'

const source = (
  await readFile(new URL('../src/services/eventViewService.js', import.meta.url), 'utf8')
).replace("import api from '@/api/axios'", 'const api = globalThis.__trackingApi')
const storage = () => {
  const data = new Map()
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }
}
let calls
async function service(post, blocked = false) {
  calls = []
  globalThis.window = { crypto: { randomUUID } }
  globalThis.localStorage = blocked
    ? {
        getItem() {
          throw Error('blocked')
        },
        setItem() {
          throw Error('blocked')
        },
      }
    : storage()
  globalThis.sessionStorage = storage()
  globalThis.__trackingApi = {
    post: (...args) => {
      calls.push(args)
      return post(...args)
    },
  }
  return import(
    `data:text/javascript;base64,${Buffer.from(source + `\n// ${randomUUID()}`).toString('base64')}`
  )
}

let attempts = 0
let tracking = await service(async () => {
  if (++attempts === 1) throw Error('offline')
})
const visitor = tracking.getVisitorId()
await tracking.trackEventView(12, { sourceCode: 'Campaign_A' })
assert.equal(calls.length, 2)
assert.equal(calls[1][1].visitor_id, visitor)
assert.equal(calls[1][1].source_code, 'campaign_a')
assert.match(calls[0][1].view_id, /^[0-9a-f-]{36}$/)
assert.deepEqual(calls[0][1], calls[1][1], 'A timeout retry must reuse the entire display payload')
assert.equal(calls[1][2].timeout, 5000)
await tracking.trackEventView(12)
assert.notEqual(calls[2][1].view_id, calls[0][1].view_id, 'A reload is a new display')
assert.equal(calls[2][1].visitor_id, visitor, 'A reload keeps the visitor identity')
const explicitDisplay = tracking.createEventViewId()
await tracking.trackEventView(12, { viewId: explicitDisplay })
await tracking.trackEventView(12, { viewId: explicitDisplay })
assert.equal(calls[3][1].view_id, calls[4][1].view_id)

tracking = await service(async () => {
  throw { response: { status: 422 } }
})
await assert.rejects(tracking.trackEventView(12))
assert.equal(calls.length, 1, 'validation errors must not retry')

tracking = await service(async () => {
  throw Error('offline')
}, true)
const fallback = tracking.getVisitorId()
await assert.rejects(tracking.trackEventView(12))
assert.equal(calls.length, 2, 'network failures have one bounded retry')
assert.equal(tracking.getVisitorId(), fallback)
assert.equal(
  sessionStorage.getItem('kakaVisitorId'),
  fallback,
  'same-tab authentication reload can retain the visitor',
)
const reloaded = await import(
  `data:text/javascript;base64,${Buffer.from(source + `\n// ${randomUUID()}`).toString('base64')}`
)
assert.equal(
  reloaded.getVisitorId(),
  fallback,
  'reload restores the visitor from available browser storage',
)
await tracking.settleEventTracking() // Failure never blocks checkout.

let complete
tracking = await service(
  () =>
    new Promise((resolve) => {
      complete = resolve
    }),
)
const pending = tracking.trackEventView(12, { sourceCode: 'first' })
await new Promise((resolve) => setTimeout(resolve, 0))
const started = performance.now()
await tracking.settleEventTracking()
assert.ok(performance.now() - started < 600, 'checkout wait is bounded even when tracking hangs')
complete()
await pending

let finishFirst
tracking = await service((_url, payload) =>
  payload.source_code === 'first'
    ? new Promise((resolve) => {
        finishFirst = resolve
      })
    : Promise.resolve(),
)
const first = tracking.trackEventView(12, { sourceCode: 'first' })
const second = tracking.trackEventView(12, { sourceCode: 'second' })
await new Promise((resolve) => setTimeout(resolve, 0))
assert.equal(calls.length, 1, 'source observations are sent in navigation order')
finishFirst()
await Promise.all([first, second])
assert.deepEqual(
  calls.map((call) => call[1].source_code),
  ['first', 'second'],
)
console.log(
  'Promoter tracking: retry, failure, storage fallback, ordering and bounded checkout checks passed.',
)
