import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const html = readFileSync(new URL('../standalone/attendees.html', import.meta.url), 'utf8')
assert.doesNotMatch(html, /\{\{ICON|ICONS_JSON|<script[^>]+src=|<link[^>]+href=/)
assert.doesNotMatch(html, /\b(?:fetch|XMLHttpRequest|localStorage|sessionStorage)\s*[.(]/)
assert.match(html, /connect-src 'none'/)
for (const [, src] of html.split('<script>')[0].matchAll(/src="([^"]+)"/g))
  assert.ok(src.startsWith('data:image/'))
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1]
new vm.Script(script)

const elements = new Map()
const timers = new Map()
let timerId = 0
let narrow = false
let printed = false
let exported = false
class Element {
  constructor(id, dataset = {}) {
    this.id = id
    this.dataset = dataset
    this.innerHTML = ''
    this.textContent = ''
    this.hidden = [
      'details',
      'notifications',
      'profileMenu',
      'navShade',
      'toast',
      'detailContext',
    ].includes(id)
    this.scrollTop = 0
    this.isConnected = true
    this.attributes = new Map()
    this.listeners = new Map()
    this.style = {}
    const classes = new Set()
    this.classList = {
      add: (name) => classes.add(name),
      remove: (name) => classes.delete(name),
      contains: (name) => classes.has(name),
      toggle: (name, force) => {
        const add = force === undefined ? !classes.has(name) : force
        if (add) classes.add(name)
        else classes.delete(name)
      },
    }
  }
  setAttribute(name, value) {
    this.attributes.set(name, value)
  }
  getAttribute(name) {
    return this.attributes.get(name) ?? null
  }
  removeAttribute(name) {
    this.attributes.delete(name)
  }
  addEventListener(name, listener) {
    this.listeners.set(name, listener)
  }
  focus() {
    document.activeElement = this
  }
  querySelector() {
    return this.link || null
  }
  append() {}
  remove() {}
  select() {}
  click() {
    if (this.download) exported = true
    this.listeners.get('click')?.({ target: this })
  }
  showModal() {
    this.open = true
  }
  getBoundingClientRect() {
    return { top: this.id.startsWith('guest-') ? 600 : 100 }
  }
}
const element = (id) => {
  if (!elements.has(id)) elements.set(id, new Element(id))
  return elements.get(id)
}
const tabs = ['all', 'discount', 'sharing'].map((tab) => new Element(tab, { tab }))
const rowElements = new Map()
const document = {
  body: new Element('body'),
  activeElement: null,
  getElementById: element,
  addEventListener(name, fn) {
    this[name] = fn
  },
  createElement: (tag) => new Element(tag),
  execCommand: () => true,
  querySelector: () => element('tabs'),
  querySelectorAll(selector) {
    if (selector === '[data-tab]') return tabs
    if (selector !== '[data-row-sale]') return []
    return [...element('rows').innerHTML.matchAll(/<tr[^>]+data-row-sale="([^"]+)"([^>]*)>/g)].map(
      ([, sale, rest]) => {
        const guest = rest.match(/data-row-guest="([^"]+)"/)?.[1]
        const key = `${sale}:${guest || ''}`
        if (!rowElements.has(key)) {
          const row = new Element(key, { rowSale: sale, ...(guest ? { rowGuest: guest } : {}) })
          row.link = new Element(`${key}:link`)
          rowElements.set(key, row)
        }
        return rowElements.get(key)
      },
    )
  },
}
const location = { hash: '' }
const context = vm.createContext({
  document,
  location,
  console,
  Intl,
  URLSearchParams,
  Blob,
  URL: { createObjectURL: () => 'blob:sample', revokeObjectURL() {} },
  navigator: {},
  setTimeout: (fn) => {
    const id = ++timerId
    timers.set(id, fn)
    return id
  },
  clearTimeout: (id) => timers.delete(id),
  requestAnimationFrame: (fn) => fn(),
  window: {
    matchMedia: (query) => ({ matches: query.includes('max-width') ? narrow : false }),
    addEventListener() {},
    print: () => {
      printed = true
    },
    isSecureContext: false,
  },
})
vm.runInContext(script, context)
const run = (code) => vm.runInContext(code, context)
const finishDetails = () => {
  const id = run('loadTimer')
  const fn = timers.get(id)
  assert.ok(fn)
  timers.delete(id)
  fn()
}
const navigate = (code) => {
  run(code)
  run('readRoute()')
}

assert.equal(run('orders.length'), 8)
assert.equal(run('orders.flatMap(o=>o.guests).length'), 14)
assert.match(element('rows').innerHTML, /View attendee/)
assert.match(element('summary').innerHTML, /<strong>14<\/strong>/)
const listBefore = element('rows').innerHTML
const orderId = run('orders[2].id')
navigate('go(orders[2].id)')
assert.equal(element('details').hidden, false)
assert.equal(element('detailScroll').attributes.get('aria-busy'), 'true')
assert.equal(element('rows').innerHTML, listBefore, 'Sale selection preserves the list DOM')
finishDetails()
assert.match(element('detailScroll').innerHTML, /Zainab Yusuf.*purchase/)
assert.equal(element('detailScroll').attributes.get('aria-busy'), 'false')
assert.ok(rowElements.get(`${orderId}:`).classList.contains('selected'))
element('detailScroll').scrollTop = 420
navigate('go(orders[2].id)')
assert.equal(
  element('detailScroll').scrollTop,
  0,
  'Reopening the active buyer returns to the purchase summary',
)

navigate('go(orders[2].id, orders[2].guests[1].id)')
finishDetails()
assert.equal(element('detailContext').textContent, 'More about Aisha Yusuf')
assert.ok(element(`guest-${run('orders[2].guests[1].id')}`).classList.contains('target'))
assert.ok(
  rowElements.get(`${orderId}:${run('orders[2].guests[1].id')}`).classList.contains('selected'),
)
assert.ok(!rowElements.get(`${orderId}:`).classList.contains('selected'))
assert.equal(element('rows').innerHTML, listBefore, 'Attendee selection also preserves the list')
narrow = true
run('setCompactInert()')
assert.equal(element('listPane').inert, true)
navigate('go()')
assert.equal(element('details').hidden, true)
assert.equal(element('listPane').inert, false)

navigate("go('','','discount','',1)")
assert.equal(run('filteredOrders().length'), 3)
assert.match(element('sourceControl').innerHTML, /EARLYBIRD/)
navigate("go('','','discount','EARLYBIRD',1)")
assert.equal(run('filteredOrders().length'), 2)
navigate("go('','','sharing','WhatsApp',1)")
assert.equal(run('filteredOrders().length'), 2)
navigate("go('','','sharing','Missing',1)")
assert.match(element('rows').innerHTML, /No sales match this source/)
navigate("go('','','all','',1)")

// A later selection cancels the first skeleton's pending content.
navigate('go(orders[0].id)')
const firstTimer = run('loadTimer')
navigate('go(orders[1].id)')
assert.ok(!timers.has(firstTimer))
finishDetails()
assert.match(element('detailScroll').innerHTML, /Tunde Bello.*purchase/)
navigate("go('missing-order')")
finishDetails()
assert.match(element('detailScroll').innerHTML, /couldn’t find this sale/)
navigate('go(orders[0].id)')
finishDetails()
assert.match(element('detailScroll').innerHTML, /Amara Okafor.*purchase/)

const arrivalId = run('orders[0].guests[0].id')
document.click({
  target: {
    closest: (selector) =>
      selector === '[data-arrival]' ? { dataset: { arrival: arrivalId } } : null,
  },
})
assert.equal(run('orders[0].guests[0].arrived'), true)
assert.match(element('detailScroll').innerHTML, /Undo arrival/)
document.click({ target: { closest: (selector) => (selector === '[data-print]' ? {} : null) } })
assert.ok(printed)
run('exportList()')
assert.ok(exported)
run("togglePopover('notifications','notificationButton')")
assert.equal(element('notifications').hidden, false)
element('readNotifications').click()
assert.equal(element('notificationBadge').hidden, true)
run('toggleNav(true)')
assert.ok(document.body.classList.contains('nav-open'))
run('toggleNav(false)')
assert.ok(!document.body.classList.contains('nav-open'))
await run("copyText('sample@example.test')")
assert.equal(element('toast').textContent, 'Copied to your clipboard.')
element('resetPreview').click()
run('readRoute()')
assert.equal(run('orders.some(o=>o.guests.some(g=>g.arrived))'), false)
assert.equal(element('details').hidden, true)
assert.equal(element('notificationBadge').hidden, false)
console.log(
  'PASS: offline single-file assets, sample totals, source filters, buyer/attendee targeting, list preservation, independent panel loading, stale-selection cancellation, invalid links, recovery, mobile layer state, arrival/reset, copy, export, print, notifications and navigation. Layout requires browser verification.',
)
