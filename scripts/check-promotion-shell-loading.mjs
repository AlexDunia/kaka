import assert from 'node:assert/strict'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createServer } from 'vite'

const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: 'custom',
})
try {
  const { default: Workspace } = await server.ssrLoadModule(
    '/src/components/event-workspace/EventWorkspace.vue',
  )
  const { default: Tabs } = await server.ssrLoadModule(
    '/src/components/event-workspace/WorkspacePromotionTabs.vue',
  )
  const { default: api } = await server.ssrLoadModule('/src/api/axios.js')
  const overview = {
    event: {
      id: 31,
      title: 'An evening together',
      starts_at: '2027-02-14T18:00:00Z',
      timezone: 'Africa/Lagos',
    },
    revenue: { currency: 'NGN' },
    ticket_types: [],
    sources: [],
  }
  // Keep request state pending without network traffic.
  api.get = () => new Promise(() => {})
  for (const tab of ['promotion', 'discounts']) {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/dashboard/events/:eventId', name: 'dashboard-event', component: {} },
        { path: '/events/:id/:slug', name: 'event-details', component: {} },
      ],
    })
    await router.push({
      path: `/dashboard/events/${overview.event.id}`,
      query: { view: 'share', ...(tab === 'discounts' ? { tab } : {}) },
    })
    const app = createSSRApp(Workspace, {
      view: 'share',
      event: overview.event,
      overview,
      events: [overview.event],
      loading: false,
    })
    app.use(createPinia()).use(router)
    app.mixin({
      created() {
        if (this.$.type.__name === 'WorkspacePromote') this.$.setupState.loading = true
      },
    })
    const html = await renderToString(app)
    assert.ok(
      !html.includes('data-page-loading="true"'),
      'Ready promotion shell must not be hidden by route loading',
    )
    assert.equal(
      (html.match(/id="rh-promo-tab-(?:promotion|discounts)"/g) || []).length,
      2,
      'Both navigation tabs remain real controls',
    )
    assert.ok(html.includes('aria-selected="true"'))
    assert.ok(
      html.includes(
        tab === 'promotion' ? 'Bring more guests to your event' : 'Give your buyers a discount',
      ),
      'Real heading remains visible during body loading',
    )
    if (tab === 'promotion') {
      const button = html.match(/<button([^>]*)>\s*Create sharing links\s*<\/button>/)
      assert.ok(button, 'The creation button has a stable label during the initial read')
      assert.doesNotMatch(
        button[1],
        /disabled|aria-busy/,
        'Reading links must not present the button as an operation in progress',
      )
    }
    assert.ok(html.includes('promo-skeleton'), 'Pending body has a skeleton')
    assert.equal(
      (html.match(/promo-skeleton__copy/g) || []).length,
      1,
      'Only the body panel heading has a skeleton; the page heading stays real',
    )
  }
  for (const [view, tab, label] of [
    ['attendees', undefined, 'Filter guest list by purchase source'],
    ['checkin', 'entrances', 'Door check-in sections'],
    ['payout', 'sales', 'Earnings sections'],
    ['settings', 'tickets', 'Event sections'],
  ]) {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/dashboard/events/:eventId', name: 'dashboard-event', component: {} },
        { path: '/events/:id/:slug', name: 'event-details', component: {} },
      ],
    })
    await router.push({ path: '/dashboard/events/31', query: { view, ...(tab ? { tab } : {}) } })
    const app = createSSRApp(Workspace, {
      view,
      event: overview.event,
      overview,
      events: [overview.event],
      loading: false,
    })
    app.use(createPinia()).use(router)
    let shellLoading
    app.mixin({
      created() {
        if (this.$.type.__name === 'EventWorkspace')
          shellLoading = this.$.setupState.showPageSkeleton
        if (this.$.type.__name === 'WorkspaceDoorCheckin') this.$.setupState.active = true
      },
    })
    const html = await renderToString(app)
    assert.equal(shellLoading, false, `${view} must not hide its ready tabbed shell`)
    assert.ok(html.includes(`aria-label="${label}"`), `${view} keeps its real tabs`)
    const header = html.match(
      /<header[^>]*class="rh-promotion-header rh-workspace-tab-header"[^>]*>([\s\S]*?)<\/header>/,
    )
    assert.ok(
      header?.[1].includes(`aria-label="${label}"`),
      `${view} keeps its strip inside the same spacing wrapper as Promotions`,
    )
    const strip = html.match(
      new RegExp(`<div[^>]*role="tablist"[^>]*aria-label="${label}"[^>]*>([\\s\\S]*?)</div>`),
    )
    assert.ok(strip, `${view} renders its persistent navigation strip`)
    assert.ok(strip[0].includes('rh-hero-tabs'), `${view} uses the shared tab surface`)
    assert.ok(strip[0].includes('rh-workspace-tabs'), `${view} uses the shared section spacing`)
    const count = { attendees: 3, checkin: 2, payout: 4, settings: 5 }[view]
    assert.equal(
      (strip[1].match(/rh-promotion-tab-motion/g) || []).length,
      count,
      `${view} keeps every emoji in a stable motion wrapper`,
    )
    assert.equal(
      (strip[1].match(/class="rh-auth-emoji rh-promotion-tab-emoji"/g) || []).length,
      count,
      `${view} keeps both active and inactive artwork present`,
    )
    if (view === 'payout') {
      assert.doesNotMatch(html, /Your earnings for|class="rhe-context"/)
      assert.ok(html.includes('Hide amounts'), 'Amount privacy remains available')
    }
  }
  const menuRouter = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:pathMatch(.*)*', component: {} }],
  })
  await menuRouter.push('/dashboard/events/31?view=share')
  for (const open of [false, true]) {
    let menuState
    const menuApp = createSSRApp(Workspace, {
      view: 'share',
      event: overview.event,
      overview,
      events: [overview.event],
      loading: false,
    })
    menuApp.use(createPinia()).use(menuRouter)
    menuApp.mixin({
      created() {
        if (this.$.type.__name === 'EventWorkspace') {
          menuState = this.$.setupState
          menuState.mobileOpen = open
        }
        if (this.$.type.__name === 'WorkspacePromote') this.$.setupState.loading = true
      },
    })
    const menuHtml = await renderToString(menuApp)
    assert.match(
      menuHtml,
      new RegExp(`aria-label="${open ? 'Close' : 'Open'} workspace navigation"`),
    )
    if (open) {
      assert.match(menuHtml, /workspace-mobile-event/)
      assert.match(menuHtml, /workspace-mobile-section-icon/)
      assert.match(menuHtml, /d="m6 6 12 12M18 6 6 18"/)
      assert.match(menuHtml, /<main[^>]* inert/)
      let prevented = false
      menuState.mobileNavigationKeys({
        key: 'Escape',
        preventDefault() {
          prevented = true
        },
      })
      assert.equal(prevented, true)
      assert.equal(menuState.mobileOpen, false)
      menuState.mobileOpen = true
      menuState.navigateMobile('attendees')
      assert.equal(menuState.mobileOpen, false)
    } else assert.doesNotMatch(menuHtml, /id="workspace-mobile-nav"/)
  }
  const navigation = []
  const app = createSSRApp(Tabs, {
    selected: 'promotion',
    onNavigate: (value) => navigation.push(value),
  })
  app.mixin({
    created() {
      if (this.$.type.__name !== 'WorkspacePromotionTabs') return
      this.$.setupState.select('promotion')
      assert.equal(navigation.length, 0, 'Selected tab does not restart navigation')
      this.$.setupState.select('discounts')
      assert.deepEqual(navigation, [{ view: 'share', tab: 'discounts' }])
    },
  })
  await renderToString(app)
  console.log(
    'PASS: persistent tabs across organiser screens, stable promotion action, body-only pending skeletons, and selected-tab navigation guard.',
  )
} finally {
  await server.close()
}
