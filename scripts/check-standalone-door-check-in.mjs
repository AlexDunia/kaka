import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const html = readFileSync(new URL('../standalone/door-check-in.html', import.meta.url), 'utf8')
const markup = html.split('<script>')[0]
assert.doesNotMatch(html, /\{\{QR_GENERATOR|\{\{ICON|ICONS_JSON|<script[^>]+src=|<link[^>]+href=/)
assert.doesNotMatch(html, /\b(?:fetch|XMLHttpRequest|localStorage|sessionStorage)\s*[.(]/)
assert.doesNotMatch(html, /from ['"]vue['"]|defineComponent\(/)
assert.match(html, /Copyright \(c\) Project Nayuki/)
assert.match(html, /connect-src 'none'/)
for (const [, src] of markup.matchAll(/src="([^"]+)"/g)) assert.ok(src.startsWith('data:image/'))
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1]
new vm.Script(script)

const elements = new Map()
const timers = new Map()
const frames = new Map()
let timerId = 0
let printed = false
const listeners = new Map()
class Element {
  constructor(id, dataset = {}) {
    this.id = id
    this.dataset = dataset
    this.innerHTML = ''
    this.textContent = ''
    this.hidden = [
      'notifications',
      'profileMenu',
      'navShade',
      'cameraWrap',
      'cameraNote',
      'scanFeedback',
      'toast',
      'editError',
    ].includes(id)
    this.open = false
    this.value = ''
    this.style = {}
    this.attributes = new Map()
    this.listeners = new Map()
    const classes = new Set()
    this.classList = {
      add: (name) => classes.add(name),
      remove: (name) => classes.delete(name),
      contains: (name) => classes.has(name),
      toggle(name, force) {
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
  click() {
    this.listeners.get('click')?.({ target: this, preventDefault() {} })
  }
  showModal() {
    this.open = true
  }
  close() {
    this.open = false
    this.listeners.get('close')?.()
  }
  append() {}
  remove() {}
  select() {}
  scrollIntoView() {}
  async play() {}
}
const element = (id) => {
  if (!elements.has(id)) elements.set(id, new Element(id))
  return elements.get(id)
}
const tabs = ['checkin', 'entrances'].map((tab) => new Element(tab, { tab }))
const document = {
  body: new Element('body'),
  activeElement: new Element('origin'),
  getElementById: element,
  addEventListener(name, fn) {
    listeners.set(name, fn)
  },
  createElement: (tag) => new Element(tag),
  execCommand: () => true,
  querySelector(selector) {
    if (selector === 'dialog[open]') return [...elements.values()].find((el) => el.open)
    if (selector === '#page h1') return element('heading')
    return element(selector)
  },
  querySelectorAll(selector) {
    if (selector === '[data-tab]') return tabs
    if (selector === '[data-admit]') return [element('admitIn'), element('admitOut')]
    return []
  },
}
const location = {
  hash: '',
  href: 'file:///C:/Users/HP/Downloads/Rush-Hour-Door-Check-In-Standalone.html',
}
const navigator = {}
const window = {
  addEventListener(name, fn) {
    listeners.set(`window:${name}`, fn)
  },
  print: () => {
    printed = true
  },
  isSecureContext: true,
}
const context = vm.createContext({
  document,
  location,
  navigator,
  window,
  console,
  Intl,
  URLSearchParams,
  URL,
  setTimeout: (fn) => {
    const id = ++timerId
    timers.set(id, fn)
    return id
  },
  clearTimeout: (id) => timers.delete(id),
  requestAnimationFrame: (fn) => {
    const id = ++timerId
    frames.set(id, fn)
    return id
  },
  cancelAnimationFrame: (id) => frames.delete(id),
})
vm.runInContext(script, context)
const run = (code) => vm.runInContext(code, context)
const finish = (timer) => {
  const id = run(timer)
  const fn = timers.get(id)
  assert.ok(fn, `Expected pending timer ${timer}`)
  timers.delete(id)
  fn()
}
const navigate = (query) => {
  run(`go(${JSON.stringify(query)})`)
  run('readRoute()')
  if (query.guest || query.entrance) finish('pageTimer')
}
const clickData = (selector, dataset) =>
  listeners.get('click')({
    target: { closest: (wanted) => (wanted === selector ? { dataset } : null) },
    button: 0,
    preventDefault() {},
  })
const json = (code) => JSON.parse(run(`JSON.stringify(${code})`))

assert.equal(run('data.guests.length'), 14)
assert.equal(run('data.tickets.length'), 8)
assert.equal(run('data.entrances.length'), 2)
assert.deepEqual(json('totals()'), { guests: 14, checked: 3, inside: 2, pending: 11 })
assert.match(element('page').innerHTML, /Scan a guest ticket/)
assert.match(element('page').innerHTML, /Guest activity/)
assert.match(element('page').innerHTML, /Page 1 of 3/)

run("filters.search='zainab'; filters.page=1")
assert.equal(run('filteredGuests().length'), 4, 'Search also matches the buyer of group attendees')
run("filters.search=''; filters.status='inside'")
assert.equal(run('filteredGuests().length'), 2)
run("filters.status='all'; filters.type='VIP'")
assert.equal(run('filteredGuests().length'), 3)
run("filters.type='all'; filters.entrance='2'")
assert.equal(run('filteredGuests().length'), 1)
run("filters.entrance='all'; filters.search='<script>alert(1)</script>'")
assert.equal(run('filteredGuests().length'), 0)
assert.match(run('guestRows(filteredGuests())'), /No guests match/)
run("filters.search=''")

// Group capacity, repeat requests, exits, re-entry, and revoked-ticket exits.
assert.equal(run("lookupTicket(' rush-demo-1003 ','1','in').id"), 'T1003')
assert.throws(() => run("lookupTicket('missing','1','in')"), /could not be found/)
assert.throws(
  () => run("recordMovement({code:'RUSH-DEMO-1003',entranceId:'1',kind:'in',count:0,key:'zero'})"),
  /whole number/,
)
assert.throws(
  () =>
    run(
      "recordMovement({code:'RUSH-DEMO-1003',entranceId:'1',kind:'in',count:1.5,key:'fraction'})",
    ),
  /whole number/,
)
run("recordMovement({code:'RUSH-DEMO-1003',entranceId:'1',kind:'in',count:3,key:'group-first'})")
assert.equal(run('guestsFor(data.tickets[2]).filter(g=>g.inside).length'), 4)
const movementCount = run('data.movements.length')
run("recordMovement({code:'RUSH-DEMO-1003',entranceId:'1',kind:'in',count:3,key:'group-first'})")
assert.equal(
  run('data.movements.length'),
  movementCount,
  'Repeating a request does not duplicate admission',
)
assert.throws(
  () =>
    run(
      "recordMovement({code:'RUSH-DEMO-1003',entranceId:'1',kind:'out',count:1,key:'group-first'})",
    ),
  /different admission/,
)

assert.throws(
  () => run("recordMovement({code:'RUSH-DEMO-1003',entranceId:'1',kind:'in',count:1,key:'full'})"),
  /Only 0 places/,
)
assert.throws(
  () =>
    run(
      "recordMovement({code:'RUSH-DEMO-1003',entranceId:'1',kind:'out',count:5,key:'too-many-exits'})",
    ),
  /Only 4 guests/,
)
run("recordMovement({code:'RUSH-DEMO-1003',entranceId:'2',kind:'out',count:2,key:'group-exit'})")
run("data.tickets[2].status='revoked'")
assert.throws(() => run("lookupTicket('RUSH-DEMO-1003','1','in')"), /revoked/)
assert.equal(run("lookupTicket('RUSH-DEMO-1003','1','out').id"), 'T1003')
run("recordMovement({code:'RUSH-DEMO-1003',entranceId:'1',kind:'out',count:2,key:'revoked-exit'})")
run("data.tickets[2].status='valid'")
run("recordMovement({code:'RUSH-DEMO-1003',entranceId:'1',kind:'in',count:4,key:'group-return'})")
assert.equal(run('totals().inside'), 5)

// Entrance schedules, validation, history preservation, and duplicate invitations.
assert.throws(() => run("saveEntrance({name:'',active:true})"), /Give your entrance/)
assert.throws(() => run("saveEntrance({name:'main entrance',active:true})"), /already uses/)
assert.throws(() => run("saveEntrance({name:'West',opens:'invalid'})"), /valid opening/)
assert.throws(
  () => run("saveEntrance({name:'West',opens:'2026-12-14T12:00Z',closes:'2026-12-14T11:00Z'})"),
  /after opening/,
)
assert.throws(() => run("saveEntrance({name:'West',contacts:[{email:'invalid'}]})"), /valid email/)
run(
  "saveEntrance({name:'West entrance',active:true,contacts:[{email:'west@example.test'},{email:'WEST@example.test'}]})",
)
assert.equal(run("data.invitations.filter(i=>i.email==='west@example.test').length"), 1)
assert.equal(run('data.entrances.length'), 3)
run("saveEntrance({name:'Main gate',active:false},'1')")
assert.equal(
  run('data.movements[0].entranceName'),
  'Main entrance',
  'Renaming keeps historical labels',
)
assert.ok(run("doorById('1').aliases.includes('Main entrance')"))
assert.throws(() => run("lookupTicket('RUSH-DEMO-1001','1','in')"), /active entrance/)
run("saveEntrance({name:'Main entrance',active:true,opens:'2099-12-14T12:00:00Z'},'1')")
assert.throws(() => run("lookupTicket('RUSH-DEMO-1001','1','in')"), /opening hours/)
assert.equal(run("lookupTicket('RUSH-DEMO-1001','1','out').id"), 'T1001')
run("saveEntrance({name:'Main entrance',active:true},'1')")

// Guest pages, ticket-wide history, editing, invalid URLs and recovery.
navigate({ tab: 'checkin', guest: 'G1009' })
assert.match(element('page').innerHTML, /Guest details/)
assert.match(element('page').innerHTML, /Edit guest details/)
assert.match(element('page').innerHTML, /Scan ticket for entry or exit/)
navigate({ tab: 'checkin', guest: 'G1009', history: true })
assert.match(element('page').innerHTML, /Zainab Yusuf’s visits/)
assert.match(element('page').innerHTML, /Checked out: 2 guests/)
run("historyFilters.day='2000-01-01'")
assert.equal(run("filteredMovements('T1003').length"), 0)
run("historyFilters.day='';historyFilters.hour='17:00'")
assert.ok(run("filteredMovements('T1001').some(m=>m.id==='M1')"), 'History uses Lagos local time')
run("historyFilters.hour=''")
assert.throws(() => run("editGuest('G1009','Zainab','bad')"), /valid email/)
run("editGuest('G1009','<img src=x onerror=alert(1)>','new@example.test')")
navigate({ tab: 'checkin', guest: 'G1009' })
assert.match(element('page').innerHTML, /&lt;img/)
assert.doesNotMatch(element('page').innerHTML, /<img src=x/)
navigate({ tab: 'checkin', guest: 'missing' })
assert.match(element('page').innerHTML, /couldn’t find this guest/)
navigate({ tab: 'entrances', entrance: 'missing' })
assert.match(element('page').innerHTML, /isn’t available/)
navigate({ tab: 'entrances', entrance: 'new' })
assert.match(element('page').innerHTML, /Create entrance/)
navigate({ tab: 'entrances', entrance: '1' })
assert.match(element('page').innerHTML, /Save changes/)
assert.match(element('page').innerHTML, /Guests checked in here/)
navigate({ tab: 'entrances' })
assert.match(element('page').innerHTML, /Staff access/)
assert.match(element('page').innerHTML, /West entrance/)
clickData('[data-revoke]', { revoke: 'S2' })
assert.equal(element('confirmDialog').open, true)
element('confirmAction').click()
assert.equal(run("data.staff.find(s=>s.id==='S2').active"), false)
clickData('[data-revoke-invite]', { revokeInvite: 'I1' })
element('confirmAction').click()
assert.equal(run("data.invitations.find(i=>i.id==='I1').revoked"), true)
clickData('[data-deactivate]', { deactivate: '2' })
element('confirmAction').click()
assert.equal(run("doorById('2').active"), false)
assert.ok(run("data.movements.some(m=>m.entranceId==='2')"))

// Scanner: invalid lookup, stale lookup cancellation, double clicks and retry recovery.
run("data=initial();openScan('1')")
assert.equal(element('scanDialog').open, true)
element('scanCode').value = 'missing'
run('findTicket()')
finish('lookupTimer')
assert.match(element('scanFeedback').textContent, /could not be found/)
element('scanCode').value = 'RUSH-DEMO-1001'
run('findTicket()')
const staleLookup = run('lookupTimer')
element('scanCode').value = 'RUSH-DEMO-1003'
run('findTicket()')
assert.ok(!timers.has(staleLookup))
finish('lookupTimer')
assert.match(element('scanResult').innerHTML, /Table for four/)
element('scanCount').value = '2'
run("commitScan('in');commitScan('in')")
finish('operationTimer')
assert.equal(run('data.movements.length'), 5, 'Double clicks produce one movement')
assert.match(element('scanFeedback').textContent, /2 guests checked in/)
element('scanCount').value = '4'
run("commitScan('in')")
finish('operationTimer')
assert.match(element('scanFeedback').textContent, /Only 1 place/)
element('scanCount').value = '1'
run("commitScan('out')")
finish('operationTimer')
assert.match(element('scanFeedback').textContent, /checked out/)
run('findTicket()')
const closingTimer = run('lookupTimer')
element('scanDialog').close()
assert.ok(!timers.has(closingTimer))

// Genuine offline QR generation, printable entrances/tickets and email preview.
const qr = run("qrSvg('RUSH-DEMO-1001')")
assert.match(qr, /viewBox="0 0 \d+ \d+"/)
assert.match(qr, /<path d="M/)
assert.match(run("entranceUrl(doorById('1'))"), /^file:.*#tab=entrances&entrance=1$/)
run("printEntrance('1')")
assert.match(element('previewBody').innerHTML, /Entrance QR code/)
clickData('[data-print-current]', {})
assert.ok(printed)
assert.match(element('printSheet').innerHTML, /<svg/)
run("showTicketQr('T1001')")
assert.match(element('previewBody').innerHTML, /RUSH-DEMO-1001/)
run("showEmailPreview('G1001')")
assert.match(element('previewBody').innerHTML, /No message has been sent/)
await run("copyText('RUSH-DEMO-1001')")
assert.equal(element('toast').textContent, 'Copied to your clipboard.')

// Camera fallback plus stream cleanup when closed before or after permission resolves.
run("openScan('1')")
await run('startCamera()')
assert.match(element('cameraNote').textContent, /not available/)
let stopped = 0
let resolveCamera
navigator.mediaDevices = {
  getUserMedia: () =>
    new Promise((resolve) => {
      resolveCamera = resolve
    }),
}
window.BarcodeDetector = class {
  async detect() {
    return []
  }
}
const pending = run('startCamera()')
run('stopCamera()')
resolveCamera({
  getTracks: () => [
    {
      stop() {
        stopped++
      },
    },
  ],
})
await pending
assert.equal(stopped, 1)
navigator.mediaDevices.getUserMedia = async () => ({
  getTracks: () => [
    {
      stop() {
        stopped++
      },
    },
  ],
})
await run('startCamera()')
assert.equal(element('cameraWrap').hidden, false)
element('scanDialog').close()
assert.equal(element('cameraWrap').hidden, true)
assert.equal(stopped, 2)

run("togglePopover('notifications','notificationButton')")
assert.equal(element('notifications').hidden, false)
element('readNotifications').click()
assert.equal(element('notificationBadge').hidden, true)
run('toggleNav(true)')
assert.ok(document.body.classList.contains('nav-open'))
run('toggleNav(false)')
assert.ok(!document.body.classList.contains('nav-open'))
element('resetPreview').click()
element('confirmAction').click()
run('readRoute()')
assert.equal(run('data.entrances.length'), 2)
assert.equal(run('data.movements.length'), 4)
assert.match(element('page').innerHTML, /Scan a guest ticket/)
run('data.entrances.forEach(e=>e.active=false); renderCurrent()')
assert.match(element('page').innerHTML, /Start door check-in/)
clickData('[data-activate]', {})
assert.equal(run('data.entrances[0].active'), true)
console.log(
  'PASS: offline assets and QR encoder; check-in/entrance routes; search, filters and pagination; guest details/history/editing; entrance validation/schedules/rename/deactivation; sample staff invitations/revocation; ticket lookup, group capacity, entry/exit/re-entry, idempotent retry, duplicate-click guard, revoked-ticket exits, failure recovery and cancellation; QR previews/printing, email preview, copying, notifications, navigation, reset and camera fallback/cleanup. Browser layout and device scanning require visual/device testing.',
)
