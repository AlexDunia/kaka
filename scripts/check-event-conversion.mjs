import assert from 'node:assert/strict'
import fs from 'node:fs'
import { webcrypto } from 'node:crypto'

const source = fs.readFileSync('src/services/eventViewService.js', 'utf8')
let fixture = 0
async function service(storage, post = async () => ({})) {
  globalThis.window = { crypto: webcrypto }
  globalThis.localStorage = storage
  globalThis.__conversionApi = { post }
  const code = source.replace(
    "import api from '@/api/axios'",
    'const api = globalThis.__conversionApi',
  )
  return import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}#${fixture++}`)
}
const uuid = '20bca9af-5136-4e8f-bc23-625b831bf951'
let saved
const stored = await service({ getItem: () => uuid.toUpperCase(), setItem: () => assert.fail() })
assert.equal(stored.getVisitorId(), uuid)
const invalid = await service({
  getItem: () => 'corrupted',
  setItem: (_, value) => {
    saved = value
  },
})
assert.match(invalid.getVisitorId(), /^[\da-f-]{36}$/)
assert.equal(invalid.getVisitorId(), saved)
const blocked = await service({
  getItem() {
    throw new Error('Storage blocked')
  },
  setItem() {
    throw new Error('Storage blocked')
  },
})
assert.equal(
  blocked.getVisitorId(),
  blocked.getVisitorId(),
  'View and checkout retain one visitor when storage fails',
)
const writeBlocked = await service({
  getItem: () => null,
  setItem() {
    throw new Error('Quota exceeded')
  },
})
assert.equal(writeBlocked.getVisitorId(), writeBlocked.getVisitorId())

const calls = []
const retry = await service({ getItem: () => uuid }, async (...args) => {
  calls.push(args)
  if (calls.length === 1) throw { response: { status: 503 } }
})
await retry.trackEventView(30, { sourceCode: 'WA' })
assert.equal(calls.length, 2)
assert.deepEqual(calls[0], calls[1], 'Retry sends the same visitor and attribution')
assert.equal(calls[0][0], '/events/30/track-view')
assert.deepEqual(calls[0][1], { visitor_id: uuid, source_code: 'wa' })
assert.equal(calls[0][2].timeout, 5000)
for (const status of [401, 403, 404, 422, 429]) {
  let attempts = 0
  const denied = await service({ getItem: () => uuid }, async () => {
    attempts++
    throw { response: { status } }
  })
  await assert.rejects(denied.trackEventView(30))
  assert.equal(attempts, 1, `Do not retry HTTP ${status}`)
}
for (const failure of [{ code: 'ERR_NETWORK' }, { response: { status: 500 } }]) {
  let attempts = 0
  const failing = await service({ getItem: () => uuid }, async () => {
    attempts++
    throw failure
  })
  await assert.rejects(failing.trackEventView(30))
  assert.equal(attempts, 2, 'Retries stay bounded')
}
let payload
const invalidSource = await service({ getItem: () => uuid }, async (_, value) => {
  payload = value
})
await invalidSource.trackEventView(30, { sourceCode: '<script>' })
assert.deepEqual(payload, { visitor_id: uuid })
const checkoutSource = fs.readFileSync('src/pages/Checkout.vue', 'utf8')
assert.match(checkoutSource, /visitorId:\s*getVisitorId\(\)/)
console.log(
  'PASS: stable visitor IDs, blocked/corrupt storage, shared checkout identity, bounded retries, terminal failures and source validation.',
)
