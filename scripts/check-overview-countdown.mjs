import assert from 'node:assert/strict'
import { createRenderer, h, nextTick, ref, ssrContextKey } from 'vue'
import { createServer } from 'vite'

const server = await createServer({
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: 'custom',
})
const originalNow = Date.now
const originalSetTimeout = globalThis.setTimeout
const originalClearTimeout = globalThis.clearTimeout
const originalDocument = globalThis.document
const originalWindow = globalThis.window
let app
try {
  const { eventCountdown, overviewStage } = await server.ssrLoadModule(
    '/src/components/event-workspace/overviewModel.js',
  )
  const { default: Countdown } = await server.ssrLoadModule(
    '/src/components/event-workspace/WorkspaceEventCountdown.vue',
  )
  const now = Date.parse('2026-12-15T22:15:00Z')
  const event = {
    id: 7,
    phase: 'upcoming',
    starts_at: '2026-12-16T00:30:00+01:00',
    ends_at: '2026-12-16T03:30:00+01:00',
    timezone: 'Africa/Lagos',
  }
  assert.deepEqual(eventCountdown(event, now), {
    state: 'upcoming',
    days: 0,
    hours: 1,
    minutes: 15,
    remaining: 4500000,
  })
  assert.equal(eventCountdown({ ...event, starts_at: 'bad' }, now).state, 'unknown')
  assert.equal(eventCountdown({ ...event, starts_at: null }, now).state, 'unknown')
  assert.equal(eventCountdown({ ...event, starts_at: '2026-12-16T00:30:00' }, now).state, 'unknown')
  assert.equal(eventCountdown({ ...event, ends_at: '2026-12-01T12:00:00Z' }, now).state, 'unknown')
  assert.equal(eventCountdown({ ...event, phase: 'draft' }, now).state, 'draft')
  assert.equal(eventCountdown({ ...event, phase: 'ended' }, now).state, 'ended')
  assert.equal(eventCountdown(event, Date.parse(event.starts_at)).state, 'live')
  assert.equal(eventCountdown(event, Date.parse(event.ends_at)).state, 'ended')
  assert.equal(
    eventCountdown(event, Date.parse(event.starts_at) - 20000).minutes,
    1,
    'Never show zero minutes before the start',
  )
  const dst = eventCountdown(
    { phase: 'upcoming', starts_at: '2026-11-01T02:30:00-05:00' },
    Date.parse('2026-11-01T01:30:00-04:00'),
  )
  assert.equal(
    dst.hours,
    2,
    'The elapsed countdown respects the server offsets across daylight-saving changes',
  )

  assert.equal(
    overviewStage(
      {
        ...event,
        phase: 'upcoming',
        starts_at: '2026-12-15T23:30:00+01:00',
        ends_at: '2026-12-16T03:30:00+01:00',
      },
      new Date('2026-12-16T01:00:00+01:00'),
    ),
    'event-day',
    'An event crossing midnight stays live until its end',
  )
  for (const state of ['cancelled', 'postponed'])
    assert.equal(eventCountdown({ ...event, phase: state }, now).state, state)
  const jobs = new Map()
  const documentListeners = new Map()
  const windowListeners = new Map()
  let sequence = 0
  let clock = now
  Date.now = () => clock
  globalThis.setTimeout = (fn, delay) => {
    const id = ++sequence
    jobs.set(id, { fn, delay })
    return id
  }
  globalThis.clearTimeout = (id) => jobs.delete(id)
  globalThis.document = {
    hidden: false,
    addEventListener: (name, fn) => documentListeners.set(name, fn),
    removeEventListener: (name) => documentListeners.delete(name),
  }
  globalThis.window = {
    addEventListener: (name, fn) => windowListeners.set(name, fn),
    removeEventListener: (name) => windowListeners.delete(name),
  }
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
  const currentEvent = ref({
    ...event,
    starts_at: new Date(clock + 60000).toISOString(),
    ends_at: new Date(clock + 360000).toISOString(),
  })
  let state
  const component = { ...Countdown, render: () => h('div') }
  app = renderer.createApp({ render: () => h(component, { event: currentEvent.value }) })
  app.provide(ssrContextKey, {})
  app.mixin({
    created() {
      if (this.$options.__file?.includes('WorkspaceEventCountdown')) state = this.$.setupState
    },
  })
  app.mount({ children: [] })
  assert.ok(state)
  assert.equal(state.countdown.minutes, 1)
  assert.equal(jobs.size, 1)
  const tick = () => {
    const [id, job] = jobs.entries().next().value
    jobs.delete(id)
    clock += job.delay
    job.fn()
  }
  tick()
  assert.equal(
    state.countdown.state,
    'live',
    'The countdown changes at the exact start without reloading the page',
  )
  document.hidden = true
  documentListeners.get('visibilitychange')()
  assert.equal(jobs.size, 0, 'Hidden tabs do not keep ticking')
  clock += 360000
  document.hidden = false
  documentListeners.get('visibilitychange')()
  assert.equal(
    state.countdown.state,
    'ended',
    'Returning to the tab catches up to the current time',
  )
  currentEvent.value = {
    ...event,
    id: 8,
    starts_at: new Date(clock + 120000).toISOString(),
    ends_at: null,
  }
  await nextTick()
  assert.equal(state.countdown.minutes, 2, 'A new server event date updates the countdown')
  clock += 60000
  windowListeners.get('focus')()
  assert.equal(state.countdown.minutes, 1)
  assert.equal(jobs.size, 1, 'Focus resync does not create duplicate timers')
  app.unmount()
  app = null
  assert.equal(jobs.size, 0)
  assert.equal(documentListeners.size, 0)
  assert.equal(windowListeners.size, 0)
  console.log(
    'PASS: API timestamp offsets, daylight saving, missing/invalid dates, draft/live/ended states, live minute updates, exact start transition, date/event changes, visibility/focus resync, single timer and cleanup.',
  )
} finally {
  app?.unmount()
  Date.now = originalNow
  globalThis.setTimeout = originalSetTimeout
  globalThis.clearTimeout = originalClearTimeout
  if (originalDocument === undefined) delete globalThis.document
  else globalThis.document = originalDocument
  if (originalWindow === undefined) delete globalThis.window
  else globalThis.window = originalWindow
  await server.close()
}
