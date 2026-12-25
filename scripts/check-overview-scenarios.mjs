import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { createSSRApp, createRenderer, h, nextTick, ref, ssrContextKey } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import {
  createOverviewScenario,
  overviewScenarios,
  overviewScenarioWeek,
  previewWeek,
} from '../src/demo/overviewScenarios.js'
import { seedData, populateSamples, overview, salesWeek } from '../src/demo/data.js'
import { eventTiming } from '../src/components/event-workspace/overviewModel.js'

const now = Date.parse('2026-12-15T13:00:00Z')
const db = populateSamples(seedData())
const event = db.events[0]
const base = overview(db, event)
const before = JSON.stringify(base)
const saved = JSON.stringify(db)
for (const free of [false, true]) {
  for (const { value } of overviewScenarios.filter((state) => state.value !== 'current')) {
    const preview = createOverviewScenario(
      { ...base, event: { ...base.event, ticket_mode: free ? 'free' : 'paid' } },
      value,
      now,
    )
    const report = preview.overview
    const timingLabel = {
      tomorrow: 'Tomorrow',
      today: 'Today',
      'event-day': 'Happening now',
      ended: 'Ended',
    }[value]
    if (timingLabel) assert.equal(eventTiming(report.event, now).label, timingLabel)
    const all = overviewScenarioWeek(preview, 'all')
    assert.equal(report.sales.units_sold, all.units_sold)
    assert.equal(report.revenue.total_minor, all.revenue_minor)
    assert.equal(
      report.sales.units_sold,
      report.ticket_types.reduce((total, tier) => total + tier.sold_units, 0),
    )
    assert.equal(
      report.sales.admission_entries_covered,
      report.ticket_types.reduce(
        (total, tier) => total + tier.sold_units * tier.people_per_unit,
        0,
      ),
    )
    assert.equal(
      all.revenue_minor,
      all.days.reduce((total, day) => total + day.revenue_minor, 0),
    )
    for (const week of new Set(report.sales_trend.all.map((day) => previewWeek(day.date)))) {
      const details = overviewScenarioWeek(preview, week)
      assert.equal(
        details.units_sold,
        details.days.reduce((total, day) => total + day.units_sold, 0),
      )
      assert.equal(
        details.revenue_minor,
        details.days.reduce((total, day) => total + day.revenue_minor, 0),
      )
      assert.equal(
        details.units_sold,
        details.sources.reduce((total, source) => total + source.units_sold, 0),
      )
      assert.equal(
        details.revenue_minor,
        details.sources.reduce((total, source) => total + source.revenue_minor, 0),
      )
      assert.ok(details.discounts.every((discount) => discount.orders <= details.units_sold))
    }
    if (free) assert.equal(all.revenue_minor, 0)
    if (value === 'sold-out') assert.equal(report.sales.available_units, 0)
    if (['published', 'draft', 'scheduled'].includes(value)) assert.equal(all.units_sold, 0)
  }
}
assert.equal(JSON.stringify(base), before, 'Scenarios do not mutate the loaded overview')
assert.equal(JSON.stringify(db), saved, 'Scenarios do not create events, orders or guests')
assert.equal(createOverviewScenario(base, 'current', now), null)
assert.equal(createOverviewScenario(base, 'invalid', now), null)
for (const instant of ['2026-03-08T04:30:00Z', '2026-11-01T04:30:00Z', '2026-12-16T04:59:45Z']) {
  const reference = Date.parse(instant)
  for (const state of ['today', 'tomorrow']) {
    const preview = createOverviewScenario(
      { ...base, event: { ...base.event, timezone: 'America/New_York' } },
      state,
      reference,
    )
    assert.equal(
      eventTiming(preview.overview.event, reference).label,
      state === 'today' ? 'Today' : 'Tomorrow',
    )
  }
}
const noSalesWeek = salesWeek(db, event, base, '2099-01-05')
assert.equal(noSalesWeek.units_sold, 0)
assert.equal(noSalesWeek.revenue_minor, 0)
assert.ok(noSalesWeek.sources.every((source) => source.units_sold === 0))

// Render the actual component tree; no browser session or real API is used.
const staticEnabled = !process.argv.includes('--live')
globalThis.localStorage = {
  getItem: (key) => (key === 'rushhour:preview:v1:active' && staticEnabled ? 'true' : null),
}
const server = await createServer({
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: 'custom',
})
try {
  const { default: Overview } = await server.ssrLoadModule(
    '/src/components/event-workspace/WorkspaceOverview.vue',
  )
  const { default: Workspace } = await server.ssrLoadModule(
    '/src/components/event-workspace/EventWorkspace.vue',
  )
  for (const { value } of overviewScenarios.filter((state) => state.value !== 'current')) {
    const preview = createOverviewScenario(base, value, now)
    const html = await renderToString(
      createSSRApp(Overview, { overview: preview.overview, preview }),
    )
    assert.doesNotMatch(
      html,
      /snapshot-daily|has the most ticket sales in this period|How your tickets are selling|NaN|Infinity/,
    )
    if (value !== 'draft') {
      assert.match(html, /overview-best-ticket/)
      assert.match(html, /best-ticket-heading/)
    }
    if (
      ['paused', 'closed', 'scheduled', 'postponed', 'cancelled', 'ended', 'sold-out'].includes(
        value,
      )
    )
      assert.doesNotMatch(html, /Reach guests with your sharing links/)
  }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/dashboard/events/:eventId', name: 'dashboard-event', component: {} }],
  })
  await router.push(`/dashboard/events/${event.id}`)
  await router.isReady()
  const app = createSSRApp(Workspace, {
    view: 'overview',
    event: base.event,
    overview: base,
    events: [base.event],
  })
  app.use(createPinia()).use(router)
  const html = await renderToString(app)
  if (staticEnabled) {
    assert.ok(
      html.indexOf('Overview test state') < html.indexOf('aria-label="Notifications"'),
      'Test selector appears before notifications',
    )
    for (const state of overviewScenarios) assert.ok(html.includes(`value="${state.value}"`))
  } else assert.doesNotMatch(html, /Overview test state/)

  Workspace.render = () => null
  globalThis.window = {
    addEventListener() {},
    removeEventListener() {},
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    sessionStorage: { getItem: () => null },
  }
  const renderer = createRenderer({
    createComment: () => ({}),
    createText: () => ({}),
    createElement: () => ({}),
    insert() {},
    remove() {},
    setText() {},
    setElementText() {},
    patchProp() {},
    parentNode() {},
    nextSibling() {},
  })
  const selectedEvent = ref(base.event)
  let state
  const mounted = renderer.createApp({
    render: () =>
      h(Workspace, {
        view: 'overview',
        event: selectedEvent.value,
        overview: base,
        events: [base.event],
      }),
  })
  mounted.provide(ssrContextKey, {}).use(createPinia()).use(router)
  mounted.mixin({
    created() {
      if (this.$.type.__name === Workspace.__name) state = this.$.setupState
    },
  })
  mounted.mount({})
  try {
    for (const option of overviewScenarios.filter((option) => option.value !== 'current')) {
      state.selectPreviewState({ target: { value: option.value } })
      await nextTick()
      if (staticEnabled) assert.equal(state.displayedOverview.preview_state, option.value)
      else
        assert.equal(
          state.displayedOverview.preview_state,
          undefined,
          'Live overview ignores test-state input',
        )
    }
    state.selectPreviewState({ target: { value: 'current' } })
    await nextTick()
    assert.equal(state.staticOverview, null, 'Returning to current restores the original report')
    state.selectPreviewState({ target: { value: 'invalid' } })
    assert.equal(state.previewState, 'current', 'Unknown state selections are rejected')
    state.selectPreviewState({ target: { value: 'selling' } })
    selectedEvent.value = { ...base.event, id: base.event.id + 1 }
    await nextTick()
    assert.equal(state.previewState, 'current', 'Changing events resets the test selection')
  } finally {
    mounted.unmount()
  }
  console.log(
    'PASS: paid/free Overview states, period-consistent tickets/money/sources, group admissions, restored cards, static header selector and no database mutation.',
  )
} finally {
  await server.close()
}
