import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { createRenderer, createSSRApp, h, nextTick, ref } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { createServer } from 'vite'
import vue from '@vitejs/plugin-vue'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'

const server = await createServer({
  configFile: false,
  plugins: [vue()],
  optimizeDeps: { noDiscovery: true, include: [] },
  resolve: { alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) } },
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
})
const originals = { now: Date.now, setTimeout, clearTimeout }
let app
try {
  const { usePageLoading } = await server.ssrLoadModule('/src/composables/usePageLoading.js')
  const { workspaceSkeletonVariant } = await server.ssrLoadModule(
    '/src/components/event-workspace/workspaceSkeleton.js',
  )
  const { default: Skeleton } = await server.ssrLoadModule(
    '/src/components/AuthenticatedPageSkeleton.vue',
  )
  const warnings = []
  // Every navigable workspace screen must have a substantive, accessible placeholder.
  for (const [page, query] of [
    ['events', {}],
    ['overview', {}],
    ['attendees', {}],
    ['purchase', {}],
    ['messages', {}],
    ['event-page', {}],
    ['checkin', {}],
    ['checkin', { tab: 'entrances' }],
    ['checkin', { entrance: 'new' }],
    ['checkin', { doorGuest: 'guest' }],
    ['checkin', { history: 'guest' }],
    ['earnings', {}],
    ['earnings', { screen: 'ticket' }],
    ['earnings', { tab: 'payouts' }],
    ...['details', 'tickets', 'checkout', 'access', 'payments'].map((tab) => ['settings', { tab }]),
    ['order', {}],
    ['banks', {}],
    ['staff', {}],
    ['journal', {}],
  ]) {
    const variant = workspaceSkeletonVariant(page, query)
    const component = createSSRApp(Skeleton, { variant })
    component.config.warnHandler = (message) => warnings.push(message)
    const html = await renderToString(component)
    assert.ok(html.includes('role="status"'), `${page} announces loading`)
    assert.ok(html.includes('aria-hidden="true"'), `${page} hides decorative shapes`)
    assert.ok(
      (html.match(/rh-skeleton-block--/g) || []).length >= 8,
      `${page} has individual elements`,
    )
  }
  assert.deepEqual(warnings, [])

  const { default: Earnings } = await server.ssrLoadModule(
    '/src/components/event-workspace/WorkspaceEarnings.vue',
  )
  const { default: api } = await server.ssrLoadModule('/src/api/axios.js')
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/dashboard/events/:eventId', component: {} }],
  })
  await router.push('/dashboard/events/30?view=payout&tab=social')
  let earnings
  const earningsApp = createSSRApp(Earnings, {
    eventId: 30,
    overview: { event: { id: 30, title: 'An evening together' }, ticket_types: [] },
  })
  earningsApp.use(createPinia()).use(router)
  earningsApp.mixin({
    created() {
      if (this.$.type.__name === 'WorkspaceEarnings') earnings = this.$.setupState
    },
  })
  await renderToString(earningsApp)
  const originalGet = api.get
  const reads = []
  try {
    api.get = () => new Promise((resolve, reject) => reads.push({ resolve, reject }))
    const first = earnings.loadLinks()
    assert.equal(earnings.linksLoading, true)
    reads[0].reject(Object.assign(new Error('Forbidden'), { response: { status: 403 } }))
    await first
    assert.equal(earnings.linksLoading, false, 'Denied access releases the sharing-link skeleton')
    assert.ok(earnings.linksError)
    const stale = earnings.loadLinks()
    const latest = earnings.loadLinks()
    reads[1].reject(new Error('Outdated failure'))
    await stale
    assert.equal(earnings.linksLoading, true, 'A stale read cannot hide the current loader')
    assert.equal(earnings.linksError, '', 'A stale error cannot overwrite the current read')
    reads[2].resolve({ data: { data: [] } })
    await latest
    assert.equal(earnings.linksLoading, false)
    assert.deepEqual(earnings.links, [])

    const { default: FinancialRecords } = await server.ssrLoadModule(
      '/src/components/event-workspace/WorkspaceFinancialRecords.vue',
    )
    let financial
    const financialApp = createSSRApp(FinancialRecords, { eventId: 30 })
    financialApp.use(createPinia())
    financialApp.mixin({
      created() {
        if (this.$.type.__name === 'WorkspaceFinancialRecords') financial = this.$.setupState
      },
    })
    await renderToString(financialApp)
    api.get = async (url) => ({
      data: url.endsWith('/earnings')
        ? { data: { by_currency: [] } }
        : { data: [], current_page: 1, last_page: 1 },
    })
    const foreground = financial.load()
    assert.equal(financial.foregroundReading, true)
    await foreground
    assert.equal(financial.reading, false)
    assert.equal(financial.foregroundReading, false)
    financial.reason = 'Keep this refund draft'
    const background = financial.load(undefined, undefined, { background: true })
    assert.equal(financial.reading, true)
    assert.equal(
      financial.foregroundReading,
      false,
      'Financial polling does not replace visible records',
    )
    await background
    assert.equal(financial.reason, 'Keep this refund draft')
    api.get = async () => {
      throw Object.assign(new Error('Forbidden'), { response: { status: 403 } })
    }
    await financial.load()
    assert.equal(financial.reading, false)
    assert.equal(financial.foregroundReading, false)
    assert.equal(financial.metrics, null, 'Revoked access clears protected financial records')
    assert.ok(financial.error)
  } finally {
    api.get = originalGet
  }

  // Deterministic clock: fast/slow requests, route changes, and cleanup without real waits.
  let time = 1000,
    id = 0
  const timers = new Map()
  Date.now = () => time
  globalThis.setTimeout = (callback, delay = 0) => {
    timers.set(++id, { callback, due: time + delay })
    return id
  }
  globalThis.clearTimeout = (timer) => timers.delete(timer)
  const advance = (duration) => {
    const target = time + duration
    for (;;) {
      const next = [...timers]
        .filter(([, timer]) => timer.due <= target)
        .sort((a, b) => a[1].due - b[1].due)[0]
      if (!next) break
      timers.delete(next[0])
      time = next[1].due
      next[1].callback()
    }
    time = target
  }
  const renderer = createRenderer({
    createElement: () => ({ children: [] }),
    createComment: () => ({}),
    createText: () => ({}),
    insert: (child, parent) => parent.children.push(child),
    remove() {},
    patchProp() {},
    setElementText() {},
    setText() {},
    parentNode() {},
    nextSibling() {},
  })
  const pending = ref(true),
    childPending = ref(false),
    destination = ref('overview')
  let parentVisible,
    childVisible,
    draft,
    mounts = 0
  const Child = {
    setup() {
      mounts++
      draft = ref('Keep my unsaved message')
      childVisible = usePageLoading({ pending: childPending })
      return () => h('input', { value: draft.value })
    },
  }
  app = renderer.createApp({
    setup() {
      parentVisible = usePageLoading({ pending, key: destination })
      return () => h('div', { hidden: parentVisible.value }, [h(Child)])
    },
  })
  app.mount({ children: [] })
  await nextTick()
  assert.equal(parentVisible.value, true)
  assert.equal(childVisible.value, false, 'Nested pages do not add a second entrance delay')
  advance(1000)
  assert.equal(parentVisible.value, true, 'A slow request never reveals premature empty data')
  pending.value = false
  advance(0)
  assert.equal(parentVisible.value, false)

  destination.value = 'messages'
  await nextTick()
  advance(449)
  assert.equal(parentVisible.value, true)
  advance(1)
  assert.equal(parentVisible.value, false, 'Cached navigation gets the same brief entrance')
  assert.equal(mounts, 1, 'Loading does not remount the form')
  assert.equal(draft.value, 'Keep my unsaved message')

  destination.value = 'purchase'
  childPending.value = true
  await nextTick()
  advance(700)
  assert.equal(parentVisible.value, false)
  assert.equal(childVisible.value, true, 'Nested requests retain their own loading state')
  childPending.value = false
  advance(0)
  assert.equal(childVisible.value, false)

  destination.value = 'guest-history'
  destination.value = 'attendees'
  await nextTick()
  advance(450)
  assert.equal(parentVisible.value, false, 'Rapid navigation settles on the current destination')
  pending.value = true
  pending.value = false
  app.unmount()
  app = null
  assert.equal(timers.size, 0, 'Unmount cancels pending reveal timers')
  console.log(
    'PASS: screen layouts, accessible loading, fast/slow requests, nested loading, cached and rapid navigation, draft preservation, and timer cleanup.',
  )
} finally {
  app?.unmount()
  Date.now = originals.now
  globalThis.setTimeout = originals.setTimeout
  globalThis.clearTimeout = originals.clearTimeout
  await server.close()
}
