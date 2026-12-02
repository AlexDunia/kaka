import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
import { drawQrExport, qrFlyerLayout, dragQrPosition } from '../src/utils/eventQrExport.js'
import { useSlug } from '../src/composables/useSlug.js'

let placements = 0
for (const [width, height] of [
  [1080, 1350],
  [1080, 1920],
  [3840, 2160],
  [4000, 6000],
]) {
  for (const position of [
    { x: 0, y: 0 },
    { x: 0.37, y: 0.63 },
    { x: 1, y: 1 },
    { x: -1, y: 2 },
  ]) {
    for (const size of [0.1, 0.22, 0.4]) {
      const box = qrFlyerLayout(width, height, position, size)
      assert.ok(box.x >= 0 && box.y >= 0)
      assert.ok(box.x + box.qrSize <= width)
      assert.ok(box.y + box.qrSize <= height)
      assert.equal(box.width, width, 'Export retains original pixels')
      assert.equal(box.height, height, 'No cropping or added footer')
      const moved = dragQrPosition({ x: 0.2, y: 0.3 }, 20, 30, box, 400, 500)
      const resizedPreview = dragQrPosition({ x: 0.2, y: 0.3 }, 40, 60, box, 800, 1000)
      assert.deepEqual(moved, resizedPreview, 'Drag placement is independent of preview scaling')
      assert.deepEqual(dragQrPosition(position, -100000, 100000, box, 400, 500), { x: 0, y: 1 })
      placements++
    }
  }
}
for (const bad of [
  [0, 10],
  [NaN, 10],
  [10, -2],
  [Infinity, 5],
  [9000, 2000],
  [8000, 8000],
])
  assert.throws(() => qrFlyerLayout(...bad))
assert.throws(() => qrFlyerLayout(100, 200, { x: NaN, y: 0 }))
assert.throws(() => qrFlyerLayout(100, 200, { x: 0, y: 0 }, 9))
assert.throws(() => dragQrPosition({ x: 0, y: 0 }, 1, 1, {}, 0, 100))
const calls = []
const context = { drawImage: (...args) => calls.push(args) }
const canvas = { getContext: () => context }
const qr = { width: 1200, height: 1200 }
assert.equal(drawQrExport(canvas, qr, null, { mode: 'qr' }), null)
assert.equal(canvas.width, 1200)
assert.equal(canvas.height, 1200)
assert.equal(calls.length, 1)
calls.length = 0
const image = { width: 480, height: 600, naturalWidth: 2400, naturalHeight: 3000 }
const layout = drawQrExport(canvas, qr, image, {
  mode: 'flyer',
  position: { x: 0.37, y: 0.63 },
  size: 0.22,
})
assert.deepEqual(calls[0], [image, 0, 0, 2400, 3000])
assert.deepEqual(calls[1], [qr, layout.x, layout.y, layout.qrSize, layout.qrSize])
assert.equal(context.imageSmoothingEnabled, false)
assert.equal(calls.length, 2, 'Only the complete flyer and QR code are saved')
assert.throws(() => drawQrExport(canvas, qr, image, { mode: 'other' }))

// Run the real save handler with isolated persistence and navigation dependencies.
const source = await readFile(new URL('../src/pages/CreateEvent.vue', import.meta.url), 'utf8')
const handler = source.slice(
  source.indexOf('async function saveEventChanges()'),
  source.indexOf('const clock = ref'),
)
async function saveCase({
  fromEvent = true,
  failed = false,
  valid = true,
  conflict = false,
  saving = false,
  edit = true,
} = {}) {
  const navigation = [],
    order = []
  const sandbox = {
    props: { embedded: false },
    isEditMode: { value: edit },
    editingEventId: { value: 30 },
    isSaving: { value: saving },
    isPublishing: { value: false },
    editorLoading: { value: false },
    editorLoadError: { value: '' },
    conflict: { value: conflict },
    editorStatus: { value: 'active' },
    validateAllEditableSteps: () => valid,
    saveError: { value: [] },
    publishErrors: { value: [] },
    persistDraft: async () => {
      order.push('save')
      if (failed) throw new Error('failed')
    },
    showToast: () => {},
    route: { query: fromEvent ? { returnTo: 'event' } : {} },
    form: { title: 'Updated event' },
    useSlug,
    router: {
      push: async (target) => {
        order.push('navigate')
        navigation.push(target)
      },
    },
    normalizeRequestErrors: () => ['save failed'],
    applyBackendErrors: () => {},
    handleWriteError: async () => {},
  }
  vm.createContext(sandbox)
  vm.runInContext(handler, sandbox)
  await sandbox.saveEventChanges()
  return { navigation, order, sandbox }
}
const saved = await saveCase()
assert.equal(saved.navigation[0].name, 'event-details')
assert.equal(saved.navigation[0].params.id, 30)
assert.equal(saved.navigation[0].params.slug, 'updated-event')
assert.deepEqual(saved.order, ['save', 'navigate'])
assert.equal((await saveCase({ fromEvent: false })).navigation.length, 0)
const failed = await saveCase({ failed: true })
assert.equal(failed.navigation.length, 0)
assert.equal(failed.sandbox.isSaving.value, false)
assert.equal((await saveCase({ valid: false })).order.length, 0)
assert.equal((await saveCase({ conflict: true })).order.length, 0)
assert.equal((await saveCase({ saving: true })).order.length, 0)
assert.equal((await saveCase({ edit: false })).order.length, 0)
console.log(
  `Passed: ${placements} QR placements, QR-only export, flyer composition, invalid options, save return, failures and duplicate-save guards.`,
)
