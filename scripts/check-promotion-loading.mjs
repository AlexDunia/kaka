import assert from 'node:assert/strict'
import { createRenderer, ref } from 'vue'
import { useMinimumLoading } from '../src/composables/useMinimumLoading.js'

const renderer = createRenderer({
  createComment: () => ({}),
  insert() {},
  remove() {},
  parentNode() {},
  nextSibling() {},
})
const pending = ref(true)
let visible
const app = renderer.createApp({
  setup() {
    visible = useMinimumLoading(pending, 40)
    return () => null
  },
})
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
app.mount({})
assert.equal(visible.value, true)
pending.value = false
assert.equal(visible.value, true, 'Fast responses retain a brief skeleton')
await wait(60)
assert.equal(visible.value, false)
pending.value = true
await wait(60)
assert.equal(visible.value, true, 'Slow requests keep the skeleton visible')
pending.value = false
pending.value = true
await wait(10)
assert.equal(visible.value, true, 'A retry cancels the previous hide timer')
pending.value = false
await wait(10)
assert.equal(visible.value, false)
pending.value = true
pending.value = false
app.unmount()
await wait(60)
assert.equal(visible.value, true, 'Unmount cancels pending timer updates')
console.log('PASS: minimum duration, slow loading, retries, and unmount cleanup.')
