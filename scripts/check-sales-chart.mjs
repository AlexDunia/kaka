import assert from 'node:assert/strict'
import { createSSRApp } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { createServer } from 'vite'

globalThis.localStorage = { getItem: () => null, setItem() {} }
const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: 'custom',
})
try {
  const { default: Overview } = await server.ssrLoadModule(
    '/src/components/event-workspace/WorkspaceOverview.vue',
  )
  async function capture(series, extra = {}) {
    let state
    const warnings = []
    const app = createSSRApp(Overview, {
      overview: {
        event: { id: 31, title: 'Sample event', timezone: 'Africa/Lagos' },
        sales: { units_sold: 18, this_week_units: 0 },
        revenue: { total_minor: 11650000 },
        generated_at: '2026-11-30T12:00:00Z',
        sales_trend: { all: series },
        ...extra,
      },
    })
    app.config.warnHandler = (message) => warnings.push(message)
    app.mixin({
      created() {
        if (this.$.type.__name === Overview.__name) state = this.$.setupState
      },
    })
    const html = (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ')
    return { html, state, warnings }
  }
  const sample = await capture([
    { date: '2026-11-16', units_sold: 9 },
    { date: '2026-11-23', units_sold: 9 },
    { date: '2026-11-30', units_sold: 0 },
  ])
  assert.deepEqual(
    sample.state.points.map((point) => point.units_sold),
    [9, 9, 0],
  )
  assert.equal(sample.state.chartTotal, 18)
  assert.equal(sample.state.detailWeek, '2026-11-16')
  assert.equal(sample.state.selectedWeek, '2026-11-16')
  assert.match(sample.html, /has-week-details/)
  assert.match(sample.html, /Tap any week to see its full stats/)
  assert.match(sample.html, /weekly-sales-week-total[^>]*>9 tickets sold/)
  assert.deepEqual(sample.state.chartTicks, [12, 9, 6, 3, 0])
  assert.equal(sample.state.weeklyLine, '50,45 150,45 250,180')
  assert.match(sample.html, /weekly-sales-axis/)
  assert.match(sample.html, /<polyline[^>]*points="50,45 150,45 250,180"/)
  assert.equal(sample.state.currentWeek, '2026-11-30')
  assert.equal(
    (sample.html.match(/<button[^>]*class="[^"]*\bweekly-sales-column\b/g) || []).length,
    3,
  )
  assert.match(sample.html, /height:75%/)
  assert.match(sample.html, /height:0%/)
  assert.match(sample.html, /is-zero/)
  assert.match(sample.html, /this week so far/)
  assert.match(sample.html, /weekly-sales-week[^>]*>Week 1/)
  assert.match(sample.html, /weekly-sales-week[^>]*>Week 2/)
  assert.match(sample.html, /weekly-sales-week[^>]*>Week 3/)
  assert.equal((sample.html.match(/class="[^"]*\boverview-card-heading\b/g) || []).length, 4)
  assert.doesNotMatch(sample.html, /class="weekly-sales-detail"/)
  assert.doesNotMatch(
    sample.html,
    /class="filter-label"|class="chart-footer"|<small>tickets<\/small>/,
  )
  assert.equal(
    sample.state.chartWeekRange({ date: '2026-11-16', end_date: '2026-11-22' }),
    '16–22 Nov 2026',
  )
  assert.match(
    sample.state.chartWeekRange({ date: '2026-12-28', end_date: '2027-01-03' }),
    /2026.*2027/,
  )
  assert.equal(
    sample.state.chartWeekRange({ date: '2026-11-30', end_date: '2026-11-30' }),
    '30 Nov 2026',
  )
  assert.doesNotMatch(sample.html, /has-many-weeks|Scroll to compare|workspace-sales-fade/)
  sample.state.selectedWeek = '2026-11-16'
  assert.equal(sample.state.detailPoint.units_sold, 9)
  const empty = await capture([])
  assert.match(empty.html, /weekly sales will appear/)
  assert.doesNotMatch(empty.html, /weekly-sales-column/)
  const zero = await capture([{ date: '2026-11-30', units_sold: 0 }])
  assert.match(zero.html, /No tickets sold in these weeks/)
  assert.equal(zero.state.chartTotal, 0)
  const long = await capture(
    Array.from({ length: 50 }, (_, index) => ({
      date: new Date(Date.UTC(2026, 0, 1 + index * 7)).toISOString().slice(0, 10),
      units_sold: index,
    })),
  )
  assert.match(long.html, /weekly-sales-plot-scroll/)
  assert.match(long.html, /Scroll to compare more weeks/)
  assert.equal(long.state.chartTotal, 1225)
  const invalid = await capture([{ date: '2026-11-30', units_sold: 1 }], {
    event: { timezone: 'Invalid/Zone' },
  })
  assert.equal(invalid.state.currentWeek, null)
  const personal = await capture([], {
    sales: {
      units_sold: 18,
      capacity_units: 100,
      this_week_units: 6,
      week_growth_state: 'up',
      week_growth_percent: 50,
    },
    buyers: { unique_buyers: 12, average_spend_minor: 900000 },
    traffic: {
      unique_visitors: 24,
      converted_visitors: 8,
      conversion_percent: 33.3,
      page_views: 30,
    },
    ticket_types: [
      {
        id: 1,
        name: 'Gold table',
        unit_type: 'table',
        sold_units: 3,
        available_units: 7,
        sold_percent: 30,
      },
    ],
    sources: [
      {
        source_code: 'wa',
        label: 'WhatsApp',
        buyers: 4,
        unique_visitors: 10,
        buyer_share_percent: 33.3,
      },
    ],
  })
  assert.match(personal.html, /Out of 100 tickets/)
  assert.match(personal.html, /50% more tickets sold than last week/)
  assert.match(personal.html, /From 12 ticket buyers/)
  assert.match(personal.html, /Visitors who bought tickets<\/span><b[^>]*>8<\/b>/)
  assert.match(personal.html, /7 tables left/)
  assert.match(personal.html, /4 people bought tickets through this link/)
  assert.match(personal.html, /You&#39;ve sold this week/)
  assert.match(personal.html, /Which tickets did your guests buy/)
  assert.doesNotMatch(personal.html, /\b(?:book|booked|booking|bookings)\b/i)
  assert.match(personal.html, /Your event page was viewed/)
  assert.match(personal.html, /30 times/)
  assert.match(personal.html, /Hide money/)
  assert.doesNotMatch(
    personal.html,
    /A few things to know|A closer look|Your tickets, one type|From your ticket bookings|Each bar is one week/,
  )
  assert.doesNotMatch(personal.html, /selling fastest|moving fastest|known source|7 seats/)
  const free = await capture([{ date: '2026-11-30', units_sold: 6 }], {
    event: { id: 31, title: 'Sample free event', ticket_mode: 'free', timezone: 'Africa/Lagos' },
    metrics: { by_currency: [{ orders: 3, admissions_covered: 6 }], actual_attendance: 2 },
  })
  assert.equal(free.warnings.length, 0)
  assert.equal(free.state.registrationOrders, 3)
  assert.equal(free.state.registrationGuestTotal, 6)
  assert.match(free.html, /6 places taken/)
  assert.match(free.html, /Your event is free/)
  assert.doesNotMatch(
    free.html,
    /You&#39;ve sold|tickets sold|ticket buyers|ticket sales came from/,
  )
  const ended = await capture([], {
    event: { id: 31, phase: 'ended' },
    sales: { units_sold: 18, capacity_units: 100, available_units: 80, reserved_units: 2 },
    ticket_types: [
      {
        id: 1,
        name: 'General admission',
        sold_units: 18,
        effective_capacity_units: 100,
        available_units: 80,
        sold_percent: 18,
      },
    ],
  })
  assert.match(ended.html, /Here&#39;s how your event did/)
  assert.match(ended.html, /You sold 18 out of 100 tickets/)
  assert.doesNotMatch(ended.html, /Event ended/)
  assert.match(ended.html, /18 sold out of 100 tickets/)
  assert.doesNotMatch(ended.html, /tickets left|still available|Nearly booked up/)
  const reserved = await capture([], {
    event: { phase: 'upcoming' },
    sales: { units_sold: 18, capacity_units: 100, available_units: 80, reserved_units: 2 },
  })
  assert.match(reserved.html, /You have 80 tickets left/)
  assert.doesNotMatch(reserved.html, /82 tickets left/)
  const soldOut = await capture([], {
    event: { phase: 'upcoming' },
    sales: { units_sold: 100, capacity_units: 100, available_units: 0 },
  })
  assert.match(soldOut.html, /Your event is sold out!/)
  const held = await capture([], {
    event: { phase: 'upcoming' },
    sales: { units_sold: 18, capacity_units: 100, available_units: 0, reserved_units: 82 },
  })
  assert.doesNotMatch(held.html, /Your event is sold out!/)
  const singular = await capture([], {
    sales: { units_sold: 1, capacity_units: 10, this_week_units: 1 },
    traffic: { page_views: 1 },
    sources: [{ source_code: 'direct', label: 'Direct link', buyers: 1 }],
    best_sales_day: { overall: { label: 'Fri, 20 Nov', units_sold: 0 } },
  })
  assert.match(singular.html, /1 ticket</)
  assert.match(singular.html, /1 time</)
  assert.match(singular.html, /Your event link/)
  assert.match(singular.html, /1 person bought tickets through this link/)
  assert.doesNotMatch(singular.html, /Direct link link|Fri, 20 Nov/)
  const noSales = await capture([], { sales: { units_sold: 0, capacity_units: 100 } })
  assert.match(noSales.html, /No one has bought a ticket yet/)
  const { useWorkspacePrivacy } = await server.ssrLoadModule(
    '/src/composables/useWorkspacePrivacy.js',
  )
  const privacy = useWorkspacePrivacy()
  privacy.amountsHidden.value = true
  const privateView = await capture([], { revenue: { total_minor: 0, this_week_minor: 0 } })
  assert.doesNotMatch(privateView.html, /No revenue yet/)
  assert.match(privateView.html, /••••••/)
  privacy.amountsHidden.value = false
  assert.match(sample.html, /repeat\(5, minmax\(0, 1fr\)\)/)
  assert.match(sample.html, /Your ticket sales/)
  const { default: Snapshot } = await server.ssrLoadModule(
    '/src/components/event-workspace/WorkspaceWeeklySnapshot.vue',
  )
  const snapshotData = {
    week: '2026-11-16',
    period: { from: '2026-11-16', until: '2026-11-22' },
    units_sold: 15,
    days: [
      { date: '2026-11-16', units_sold: 5 },
      { date: '2026-11-17', units_sold: 10 },
    ],
    sources: [{ label: 'WhatsApp', units_sold: 9 }],
    discounts: [{ code: 'SAVE15', partner: 'Sydney', orders: 2 }],
  }
  const snapshotHtml = await renderToString(
    createSSRApp(Snapshot, {
      points: sample.state.points,
      selectedWeek: '2026-11-16',
      details: snapshotData,
    }),
  )
  assert.doesNotMatch(snapshotHtml, /snapshot-day-track|<svg[^>]*viewBox="0 0 100/)
  assert.match(snapshotHtml, /From your sharing links/)
  assert.doesNotMatch(snapshotHtml, /<thead|scope="col"/)
  assert.match(snapshotHtml, /scope="row"/)
  assert.doesNotMatch(
    snapshotHtml,
    /rh-data-table/,
    'compact cards must not inherit the 600px dashboard table width',
  )
  assert.match(snapshotHtml, /Sydney/)
  assert.match(snapshotHtml, /9 tickets/)
  assert.match(snapshotHtml, /Your ticket sales in week 1/)
  assert.match(snapshotHtml, /16 November - 22 November 2026/)
  assert.match(snapshotHtml, /width:60%/)
  assert.doesNotMatch(snapshotHtml, /Previous week|Next week|snapshot-navigation/)
  assert.match(snapshotHtml, /<select[^>]*id="snapshot-period"/)
  assert.match(snapshotHtml, /All time/)
  assert.equal((snapshotHtml.match(/<option /g) || []).length, sample.state.points.length + 1)
  assert.doesNotMatch(snapshotHtml, /snapshot-week-card|snapshot-weeks|Prototype testing options/)
  assert.equal((snapshotHtml.match(/class="snapshot-table"/g) || []).length, 2)
  assert.equal((snapshotHtml.match(/rh-card-heading--stacked/g) || []).length, 2)
  assert.match(snapshotHtml, /WhatsApp/)
  assert.match(snapshotHtml, /snapshot-number[^>]*>15<\/strong>/)
  assert.match(snapshotHtml, /SAVE15/)
  assert.match(snapshotHtml, /<td[^>]*>2 orders<\/td>/)

  assert.match(snapshotHtml, /appear in both cards/)
  const limitedSnapshot = await renderToString(
    createSSRApp(Snapshot, {
      points: sample.state.points,
      hasSharingLinks: true,
      discountsHref: '/dashboard/events/31?view=share&tab=discounts',
      sharingLinksHref: '/dashboard/events/31?view=share',
      details: {
        ...snapshotData,
        sources: Array.from({ length: 6 }, (_, i) => ({ label: `Link ${i}`, units_sold: 6 - i })),
        discounts: Array.from({ length: 6 }, (_, i) => ({ code: `CODE${i}`, orders: 6 - i })),
      },
    }),
  )
  assert.equal((limitedSnapshot.match(/scope="row"/g) || []).length, 8)
  assert.doesNotMatch(limitedSnapshot, /Link 4|CODE4|Link 5|CODE5/)
  assert.match(limitedSnapshot, /Go to discount codes/)
  assert.match(limitedSnapshot, /Go to sharing links/)
  assert.equal((limitedSnapshot.match(/<a[^>]*class="snapshot-link"/g) || []).length, 2)
  assert.match(limitedSnapshot, /href="\/dashboard\/events\/31\?view=share/)
  assert.doesNotMatch(limitedSnapshot, /<button[^>]*>\s*Go to/)

  const allTimeSnapshot = await renderToString(
    createSSRApp(Snapshot, {
      points: sample.state.points,
      details: { ...snapshotData, week: 'all', units_sold: 18 },
      currentWeek: '2026-11-30',
    }),
  )
  assert.match(allTimeSnapshot, /Your ticket sales/)
  assert.doesNotMatch(allTimeSnapshot, /Your ticket sales in week/)
  assert.match(allTimeSnapshot, /snapshot-number[^>]*>18<\/strong>/)
  assert.match(allTimeSnapshot, /Week 3 \(This week\)/)
  const loadingSnapshot = await renderToString(
    createSSRApp(Snapshot, {
      points: sample.state.points,
      selectedWeek: '2026-11-16',
      loading: true,
    }),
  )
  assert.match(loadingSnapshot, /aria-busy="true"/)
  assert.match(loadingSnapshot, /From your sharing links/)
  assert.match(loadingSnapshot, /From your discount codes/)
  assert.equal((loadingSnapshot.match(/rh-skeleton-rows/g) || []).length, 2)
  assert.doesNotMatch(loadingSnapshot, /No sharing sources|No discount codes used|SAVE15/)
  const noCodesSnapshot = await renderToString(
    createSSRApp(Snapshot, {
      points: sample.state.points,
      selectedWeek: '2026-11-16',
      details: { ...snapshotData, discounts: [] },
    }),
  )
  assert.match(noCodesSnapshot, /You have no discount codes yet/)
  assert.match(noCodesSnapshot, /Create discount code/)
  const unusedCodesSnapshot = await renderToString(
    createSSRApp(Snapshot, {
      points: sample.state.points,
      selectedWeek: '2026-11-16',
      details: { ...snapshotData, discounts: [{ code: 'UNUSED', orders: 0 }] },
    }),
  )
  assert.match(unusedCodesSnapshot, /UNUSED/)
  assert.match(unusedCodesSnapshot, /<td[^>]*>0 orders<\/td>/)
  assert.doesNotMatch(unusedCodesSnapshot, /You have no discount codes yet|Create discount code/)
  const zeroSnapshot = await renderToString(
    createSSRApp(Snapshot, {
      points: [],
      details: {
        week: '2026-11-16',
        days: [{ date: '2026-11-16', units_sold: 0 }],
        sources: [],
        discounts: [],
      },
      isFree: true,
    }),
  )
  assert.doesNotMatch(zeroSnapshot, /NaN|Infinity/)
  assert.match(zeroSnapshot, /No links yet. Create one to track registrations/)
  assert.doesNotMatch(
    zeroSnapshot,
    /Share your links to help more people|No registrations recorded/,
  )
  const emptyLinksSnapshot = await renderToString(
    createSSRApp(Snapshot, {
      points: [],
      hasSharingLinks: true,
      details: { units_sold: 0, sources: [], discounts: [] },
    }),
  )
  assert.match(emptyLinksSnapshot, /No sales from your links this period/)
  assert.doesNotMatch(emptyLinksSnapshot, /No links yet|Share your links to help more people/)

  assert.match(zeroSnapshot, /places registered/)
  assert.match(zeroSnapshot, /snapshot-metric--empty/)
  assert.match(zeroSnapshot, /rh-input snapshot-period/)
  assert.match(zeroSnapshot, /snapshot-filter-arrow/)
  assert.doesNotMatch(snapshotHtml, /snapshot-metric--empty/)

  assert.match(zeroSnapshot, /Create sharing link/)
  assert.match(unusedCodesSnapshot, /No discount codes used for this period/)
  assert.ok(
    snapshotHtml.indexOf('snapshot-number') <
      snapshotHtml.indexOf('16 November - 22 November 2026'),
  )
  console.log(
    'PASS: five-week slots, period dropdown, source meters, discount tables, skeletons and empty states.',
  )

  const api = (await server.ssrLoadModule('/src/api/axios.js')).default
  const pending = new Map()
  let weekRequests = 0
  api.defaults.adapter = (config) =>
    new Promise((resolve) => {
      weekRequests++
      assert.equal(config.url, '/dashboard/events/31/sales-week')
      pending.set(config.params.week, (data) =>
        resolve({ data: { data }, status: 200, statusText: 'OK', headers: {}, config }),
      )
    })
  const firstWeek = sample.state.openWeek(sample.state.points[0])
  assert.equal(sample.state.weekLoading, true)
  await sample.state.openWeek(sample.state.points[0])
  assert.equal(sample.state.detailWeek, '2026-11-16')
  const secondWeek = sample.state.openWeek(sample.state.points[1])
  while (pending.size < 2) await new Promise((resolve) => setImmediate(resolve))
  assert.equal(weekRequests, 2, 'repeated clicks while loading must reuse the request')
  const details = {
    week: '2026-11-23',
    days: [{ date: '2026-11-23', units_sold: 9 }],
    sources: [{ label: 'WhatsApp', units_sold: 9 }],
    discounts: [],
  }
  pending.get('2026-11-23')(details)
  await secondWeek
  pending.get('2026-11-16')({ week: '2026-11-16', days: [] })
  await firstWeek
  assert.deepEqual(
    sample.state.weekDetails,
    details,
    'a late response must not replace the selected week',
  )
  assert.equal(sample.state.weekLoading, false)
  api.defaults.adapter = async () => {
    throw { response: { status: 403 } }
  }
  await sample.state.openWeek(sample.state.points[2])
  assert.ok(sample.state.weekError)
  assert.equal(sample.state.weekDetails, null, 'failed requests must not show old data')
  api.defaults.adapter = async (config) => ({
    data: { data: details },
    status: 200,
    statusText: 'OK',
    headers: {},
    config,
  })
  await sample.state.openWeek(sample.state.points[1])
  assert.equal(sample.state.weekError, '')
  assert.deepEqual(sample.state.weekDetails, details)
  sample.state.closeWeek()
  assert.equal(sample.state.detailWeek, '')
  assert.equal(sample.state.weekDetails, null)
  pending.clear()
  weekRequests = 0
  api.defaults.adapter = (config) =>
    new Promise((resolve) => {
      weekRequests++
      pending.set(config.params.week, (data) =>
        resolve({ data: { data }, status: 200, statusText: 'OK', headers: {}, config }),
      )
    })
  const allPeriod = sample.state.openSalesPeriod('all')
  await sample.state.openSalesPeriod('all')
  const chosenPeriod = sample.state.openSalesPeriod('2026-11-23')
  while (pending.size < 2) await new Promise((resolve) => setImmediate(resolve))
  assert.equal(weekRequests, 2)
  pending.get('2026-11-23')({ ...details, units_sold: 9 })
  await chosenPeriod
  pending.get('all')({ week: 'all', units_sold: 18, sources: [], discounts: [] })
  await allPeriod
  assert.equal(sample.state.salesPeriod, '2026-11-23')
  assert.equal(
    sample.state.periodDetails.units_sold,
    9,
    'late All time response must not replace a selected week',
  )
  assert.equal(sample.state.periodLoading, false)
  api.defaults.adapter = async () => {
    throw { response: { status: 403 } }
  }
  await sample.state.openSalesPeriod('all')
  assert.ok(sample.state.periodError)
  assert.equal(sample.state.periodDetails, null)
  api.defaults.adapter = async (config) => ({
    data: { data: { week: 'all', units_sold: 18, sources: [], discounts: [] } },
    status: 200,
    statusText: 'OK',
    headers: {},
    config,
  })
  await sample.state.openSalesPeriod('all')
  assert.equal(sample.state.periodError, '')
  assert.equal(sample.state.periodDetails.units_sold, 18)
  console.log(
    'PASS: All time/week selection, duplicate suppression, stale responses, denied access and retry.',
  )
  console.log(
    'PASS: weekly drill-down, stale-response protection, denied access, failure recovery and close behavior.',
  )
  console.log(
    'PASS: chart behavior, data-aware wording, conversion scope, free registrations, and privacy',
  )
} finally {
  await server.close()
}
