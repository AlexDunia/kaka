import assert from 'node:assert/strict'
import {
  createOverviewNavigator,
  overviewNavigationPlan,
} from '../src/components/event-workspace/overviewNavigation.js'

assert.deepEqual(
  overviewNavigationPlan('attendees').steps.map((step) => step.cue),
  ['attendees'],
)
assert.deepEqual(
  overviewNavigationPlan({ view: 'share' }).steps.map((step) => step.cue),
  ['share', 'promotion'],
)
assert.deepEqual(overviewNavigationPlan({ view: 'share', journey: 'discounts' }).destination, {
  view: 'share',
  tab: 'discounts',
})
assert.deepEqual(
  overviewNavigationPlan({ view: 'promo', screen: 'create-discount' }).steps.map(
    (step) => step.cue,
  ),
  ['share', 'discounts', 'create-discount'],
)
assert.deepEqual(
  overviewNavigationPlan({ view: 'edit', tab: 'details' }).steps.map((step) => step.cue),
  ['settings', 'details'],
)
assert.deepEqual(overviewNavigationPlan('event-page').destination, { view: 'event-page' })

function harness(overrides = {}) {
  const routes = [],
    shown = [],
    reads = []
  const navigator = createOverviewNavigator({
    navigate: (destination, options) => routes.push({ destination, ...options }),
    show: (step) => shown.push(step),
    pause: async () => {},
    ready: async (destination) => {
      reads.push(destination)
    },
    reducedMotion: () => false,
    ...overrides,
  })
  return { ...navigator, routes, shown, reads }
}
const discount = harness()
await discount.go({ view: 'promo', screen: 'create-discount' })
assert.deepEqual(discount.routes, [
  { destination: { view: 'share' }, replace: false },
  { destination: { view: 'share', tab: 'discounts' }, replace: true },
  { destination: { view: 'share', tab: 'discounts', screen: 'create-discount' }, replace: true },
])
assert.equal(discount.shown.at(-1), null)
assert.equal(discount.reads.length, 3)
const links = harness()
await links.go('share')
assert.equal(links.routes.length, 1, 'do not navigate or request the same page twice')
assert.deepEqual(
  links.shown.filter(Boolean).map((step) => step.cue),
  ['share', 'promotion'],
)

const reduced = harness({
  reducedMotion: () => true,
  pause: () => assert.fail('reduced motion must skip delays'),
})
await reduced.go({ view: 'promo', screen: 'create-discount' })
assert.deepEqual(reduced.routes, [
  { destination: { view: 'share', tab: 'discounts', screen: 'create-discount' } },
])
assert.equal(reduced.shown.filter(Boolean).length, 0)

let release
const interrupted = harness({
  pause: () =>
    new Promise((resolve) => {
      release = resolve
    }),
})
const pending = interrupted.go('attendees')
interrupted.cancel()
release()
await pending
assert.equal(interrupted.routes.length, 0, 'cancel before navigation must keep the current page')

let finishLoading
const loading = harness({
  ready: () =>
    new Promise((resolve) => {
      finishLoading = resolve
    }),
})
const loadingRequest = loading.go({ view: 'promo' })
await Promise.resolve()
assert.equal(loading.routes.length, 1, 'wait for Promotions before selecting Discounts')
loading.cancel()
finishLoading()
await loadingRequest
assert.equal(loading.routes.length, 1, 'a cancelled load must not advance to Discounts')

let releaseOld
let calls = 0
const superseded = harness({
  pause: () =>
    ++calls === 1
      ? new Promise((resolve) => {
          releaseOld = resolve
        })
      : Promise.resolve(),
})
const old = superseded.go('share')
await superseded.go('attendees')
releaseOld()
await old
assert.deepEqual(
  superseded.routes.map((route) => route.destination.view),
  ['attendees'],
)
assert.equal(superseded.shown.at(-1), null)

const failure = harness({
  ready: async () => {
    throw new Error('page unavailable')
  },
})
await assert.rejects(failure.go({ view: 'promo' }), /page unavailable/)
assert.equal(failure.routes.length, 1)
assert.equal(failure.shown.at(-1), null, 'a failed load must clear the guide')
await failure.go('attendees').catch(() => {})
assert.equal(failure.routes.length, 2, 'a new attempt can start after a failure')
console.log(
  'PASS: overview routes, ordered steps, history replacement, duplicate suppression, reduced motion, cancellation, stale work, load failure and retry.',
)

// Exercise the workspace's real router watcher and cancellation wiring.
const { createServer } = await import('vite')
const { createRenderer, h, nextTick, ssrContextKey } = await import('vue')
const { createMemoryHistory, createRouter } = await import('vue-router')
const { createPinia } = await import('pinia')
const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
})
const router = createRouter({
  history: createMemoryHistory(),
  routes: [{ path: '/events/:id', component: { render: () => null } }],
})
await router.push('/events/31')
let state
let app
const routed = []
try {
  const Workspace = (
    await server.ssrLoadModule('/src/components/event-workspace/EventWorkspace.vue')
  ).default
  Workspace.render = () => null
  globalThis.window = {
    addEventListener() {},
    removeEventListener() {},
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    sessionStorage: { getItem: () => null },
  }
  const renderer = createRenderer({
    createComment: () => ({}),
    insert() {},
    remove() {},
    parentNode() {},
    nextSibling() {},
  })
  app = renderer.createApp({
    render: () =>
      h(Workspace, {
        view: router.currentRoute.value.query.view || 'overview',
        event: { id: 31, ticket_mode: 'paid' },
        overview: { event: { id: 31, ticket_mode: 'paid' } },
        onNavigate(destination) {
          routed.push(destination)
          const { replace, ...query } = destination
          void router[replace ? 'replace' : 'push']({ query })
        },
      }),
  })
  app.provide(ssrContextKey, {})
  app.use(router)
  app.use(createPinia())
  app.mixin({
    created() {
      if (this.$.type.__name === Workspace.__name) state = this.$.setupState
    },
  })
  app.mount({})
  async function until(check) {
    const limit = Date.now() + 12000
    while (!check()) {
      assert.ok(Date.now() < limit, 'workspace navigation timed out')
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
    await nextTick()
  }
  await until(() => !state.pageSkeleton)
  state.navigateOverview({ view: 'promo', screen: 'create-discount' })
  await until(() => !state.navigationGuide)
  assert.deepEqual(
    routed.map((item) => [item.view, item.tab, item.screen]),
    [
      ['share', undefined, undefined],
      ['share', 'discounts', undefined],
      ['share', 'discounts', 'create-discount'],
    ],
  )
  router.back()
  await until(() => router.currentRoute.value.fullPath === '/events/31')
  state.navigateOverview('attendees')
  await router.push({ query: { view: 'settings' } })
  await until(() => !state.navigationGuide)
  assert.equal(
    router.currentRoute.value.query.view,
    'settings',
    'a user route change must cancel pending navigation',
  )
  state.navigateOverview('attendees')
  state.overviewNavigator.cancel()
  await new Promise((resolve) => setTimeout(resolve, 500))
  assert.equal(router.currentRoute.value.query.view, 'settings')
  globalThis.window.matchMedia = () => ({
    matches: true,
    addEventListener() {},
    removeEventListener() {},
  })
  state.navigateOverview({ view: 'promo' })
  await until(() => router.currentRoute.value.query.tab === 'discounts')
  assert.equal(state.navigationGuide, null)
  const destinations = [
    [{ view: 'edit', tab: 'tickets' }, 'settings'],
    [{ view: 'edit', tab: 'details' }, 'settings'],
    [{ view: 'settings' }, 'settings'],
    [{ view: 'share', tab: 'discounts', screen: 'discount', discount: '12' }, 'share'],
    [{ view: 'share', tab: 'discounts', screen: 'edit-discount', discount: '12' }, 'share'],
    [{ view: 'promo', screen: 'create-discount' }, 'share'],
    [{ view: 'purchase', purchase: '12' }, 'attendees'],
    [{ view: 'event-page' }, 'overview'],
    ...['overview', 'attendees', 'share', 'email', 'checkin', 'payout'].map((view) => [
      { view },
      view,
    ]),
  ]
  for (const [query, expected] of destinations) {
    await router.push({ query })
    await nextTick()
    assert.equal(state.activeView, expected, `sidebar parent for ${JSON.stringify(query)}`)
  }
  router.back()
  await until(() => router.currentRoute.value.query.view === 'checkin')
  assert.equal(state.activeView, 'checkin')
  router.forward()
  await until(() => router.currentRoute.value.query.view === 'payout')
  assert.equal(state.activeView, 'payout')
  console.log('PASS: sidebar parent follows direct and nested routes, browser Back and Forward.')
  console.log(
    'PASS: workspace integration, page readiness, browser Back, external route cancellation, user interruption and reduced motion.',
  )
} finally {
  app?.unmount()
  await server.close()
  delete globalThis.window
}
