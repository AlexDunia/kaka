import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

let mount, unmount, queued
const listeners = new Map()
let anchorTop = 100
let visible = true
let containerLeft = 226
let containerTop = 70
let headerBottom = 70
let splitView = false
let bannerBottom = 52
let tabHeight = 80
const saleOffsets = new Map()
const saleWorkspace = {
  style: {
    setProperty: (key, value) => saleOffsets.set(key, value),
    removeProperty: (key) => saleOffsets.delete(key),
  },
}
const classes = new Set()
const values = new Map()
const bounds = () => ({ top: anchorTop, left: 280, width: 960, height: tabHeight })
let spacer
const header = {
  closest: () => (splitView ? saleWorkspace : null),
  getClientRects: () => (visible ? [{}] : []),
  querySelector: () => ({}),
  getBoundingClientRect: () =>
    classes.has('is-pinned-workspace-tabs')
      ? {
          ...bounds(),
          left: containerLeft + parseFloat(header.style.left || 0),
          top: containerTop + parseFloat(header.style.top || 0),
        }
      : bounds(),
  classList: { add: (key) => classes.add(key), remove: (key) => classes.delete(key) },
  style: {
    setProperty: (key, value) => values.set(key, value),
    removeProperty: (key) => values.delete(key),
  },
  before: (value) => {
    spacer = value
  },
}
const topbar = { getBoundingClientRect: () => ({ bottom: headerBottom, left: 220, width: 1080 }) }
const root = {
  value: {
    querySelectorAll: () => [header],
    querySelector: (selector) =>
      selector === '.topbar'
        ? topbar
        : selector === '#nx-bar'
          ? { getBoundingClientRect: () => ({ bottom: bannerBottom }) }
          : {},
  },
}
const context = {
  onMounted: (fn) => {
    mount = fn
  },
  onBeforeUnmount: (fn) => {
    unmount = fn
  },
  requestAnimationFrame: (fn) => {
    queued = fn
    return 1
  },
  cancelAnimationFrame: () => {
    queued = null
  },
  ResizeObserver: class {
    observe() {}
    disconnect() {}
  },
  MutationObserver: class {
    observe() {}
    disconnect() {}
  },
  window: {
    addEventListener: (name, fn) => listeners.set(name, fn),
    removeEventListener: (name) => listeners.delete(name),
  },
  document: {
    createElement: () => ({
      style: {},
      setAttribute() {},
      getBoundingClientRect: bounds,
      remove() {
        spacer = null
      },
    }),
  },
}
const source = readFileSync('src/composables/usePinnedWorkspaceTabs.js', 'utf8')
  .replace(/^import .*\n/, '')
  .replace('export function', 'function')
vm.runInNewContext(source + '\nusePinnedWorkspaceTabs(root)', { ...context, root })
mount()
const flush = () => {
  const fn = queued
  queued = null
  fn?.()
}
flush()
assert.equal(classes.size, 0)
anchorTop = 60
listeners.get('scroll')()
flush()
assert.ok(classes.has('is-pinned-workspace-tabs'))
assert.equal(header.getBoundingClientRect().top, 70)
assert.equal(header.getBoundingClientRect().left, 280)
assert.equal(values.get('--pinned-tabs-background-width'), '1080px')
assert.equal(values.get('--pinned-tabs-cover-top'), '70px')
assert.equal(spacer.style.height, '80px')
splitView = true
anchorTop = 20
listeners.get('resize')()
flush()
assert.equal(classes.size, 0, 'Split-view tabs use their own scroll container')
assert.equal(spacer, null, 'Independent scrolling needs no document spacer')
assert.equal(saleOffsets.get('--attendee-table-top'), '80px')
assert.equal(saleOffsets.get('--sale-sticky-top'), '0px')
bannerBottom = 0
tabHeight = 112
anchorTop = -10
listeners.get('resize')()
flush()
assert.equal(
  saleOffsets.get('--attendee-table-top'),
  '112px',
  'Wrapped tabs update the table heading offset',
)
bannerBottom = 52
tabHeight = 80
splitView = false
// The same algorithm must work with and without a containing-block offset.
containerLeft = 0
containerTop = 0
listeners.get('resize')()
flush()
assert.equal(header.getBoundingClientRect().top, 70)
assert.equal(saleOffsets.size, 0, 'Closing the split view restores the normal header offsets')
assert.equal(header.getBoundingClientRect().left, 280)
headerBottom = 63
containerTop = 25
anchorTop = 10
listeners.get('scroll')()
flush()
assert.equal(header.getBoundingClientRect().top, 63)
assert.equal(values.get('--pinned-tabs-cover-top'), '63px')
// Scrolling upward while still pinned retains a continuous opaque cover.
anchorTop = 50
listeners.get('scroll')()
flush()
assert.equal(header.getBoundingClientRect().top, 63)
assert.equal(values.get('--pinned-tabs-cover-top'), '63px')
headerBottom = 70
anchorTop = 110
listeners.get('scroll')()
flush()
assert.equal(classes.size, 0)
assert.equal(spacer, null)
anchorTop = 20
listeners.get('scroll')()
flush()
visible = false
listeners.get('scroll')()
flush()
assert.equal(classes.size, 0)
assert.equal(spacer, null)
unmount()
assert.equal(listeners.size, 0)
assert.equal(values.size, 0)
console.log(
  'PASS: pin threshold, original layout reservation, full-width background, scroll-back, hidden route cleanup, and listener cleanup.',
)

const layout = readFileSync('src/styles/authenticated-layout.css', 'utf8')
const entrance = layout.match(/@keyframes rh-content-enter\s*\{[\s\S]*?(?=@keyframes)/)?.[0]
assert.match(entrance, /to\s*\{[^}]*transform:\s*none;/)
const tabsCss = readFileSync('src/styles/hero-tabs.css', 'utf8')
assert.match(tabsCss, /padding: var\(--ds-space-8\) 0 var\(--ds-space-16\) !important/)
assert.match(tabsCss, /:has\(\s*\.is-pinned-workspace-tabs\s*\)\s*\{\s*transform: none !important/)
