import assert from 'node:assert/strict'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { createPinia } from 'pinia'
import { createServer } from 'vite'

const server = await createServer({
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: 'custom',
})
try {
  const { default: Overview } = await server.ssrLoadModule(
    '/src/components/event-workspace/WorkspaceOverview.vue',
  )
  const { default: api } = await server.ssrLoadModule('/src/api/axios.js')
  const { useDashboardStore } = await server.ssrLoadModule('/src/stores/dashboard.js')
  const { ticketDisplayVariants } = await server.ssrLoadModule(
    '/src/components/event-workspace/overviewModel.js',
  )
  assert.deepEqual(ticketDisplayVariants([{}, {}, {}, {}, {}, {}]), [0, 1, 2, 3, 4, 0])
  assert.deepEqual(ticketDisplayVariants([{ display_variant: 3 }, { display_variant: 1 }]), [3, 1])
  for (const tickets of [
    Array.from({ length: 1000 }, () => ({})),
    Array.from({ length: 1000 }, () => ({ display_variant: 0 })),
    [
      { display_variant: -1 },
      { display_variant: 8 },
      { display_variant: null },
      { display_variant: '1' },
    ],
  ]) {
    const variants = ticketDisplayVariants(tickets)
    assert.equal(variants.length, tickets.length)
    variants.forEach((variant, index) => {
      assert.ok(variant >= 0 && variant < 5)
      if (index) assert.notEqual(variant, variants[index - 1])
    })
  }
  const store = useDashboardStore(createPinia())
  const fixture = (id, currency = 'NGN') => ({
    event: { id, title: `Event ${id}`, phase: 'upcoming', ticket_mode: 'paid' },
    sales: {
      units_sold: 12,
      capacity_units: 20,
      available_units: 5,
      reserved_units: 3,
      sold_percent: 60,
    },
    revenue: { currency, total_minor: 123456 },
    metrics: { by_currency: [{ currency, ticket_revenue_minor: 123456 }] },
    traffic: { page_views: 42, unique_visitors: 20, converted_visitors: 5, conversion_percent: 25 },
  })
  let payload = fixture(7)
  let calls = 0
  let failure = false
  api.defaults.adapter = async (config) => {
    calls++
    assert.equal(config.url, `/dashboard/events/${payload.event.id}/overview`)
    if (failure) throw new Error('Test network failure')
    return { config, data: { data: payload }, status: 200, statusText: 'OK', headers: {} }
  }
  const summary = async () => {
    const html = await renderToString(
      createSSRApp(Overview, { overview: store.getOverview(payload.event.id) }),
    )
    assert.equal((html.match(/id="rh-overview-glance"/g) || []).length, 0)
    assert.equal((html.match(/class="overview-hero-stats"/g) || []).length, 1)
    assert.equal((html.match(/class="overview-hero-stat"/g) || []).length, 4)
    assert.ok(!html.includes('Since you published your event'))
    assert.equal(
      (html.match(/class="metric (?:revenue-metric )?overview-summary-card"/g) || []).length,
      0,
    )
    return html
      .slice(
        html.indexOf('class="overview-hero-stats"'),
        html.indexOf('class="overview-ticket-shelf'),
      )
      .replace(/&#39;/g, "'")
      .replace(/>\s+/g, '>')
      .replace(/\s+</g, '<')
  }
  await store.fetchOverview(7)
  let html = await summary()
  for (const value of [
    "You've sold",
    "You've made",
    'You have',
    'Out of 20 tickets',
    '₦1,234.56',
    '>12<',
    '>5<',
    '>42<',
  ]) {
    assert.ok(html.includes(value), `Summary displays ${value} from the overview response`)
  }
  await store.fetchOverview(7)
  assert.equal(calls, 1, 'The four cards share one cached overview response')

  payload = fixture(7)
  payload.sales.units_sold = 14
  payload.sales.available_units = 3
  payload.metrics.by_currency[0].ticket_revenue_minor = 150001
  store.invalidateOverview(7)
  await store.fetchOverview(7)
  html = await summary()
  assert.ok(html.includes('>14<') && html.includes('>3<') && html.includes('₦1,500.01'))

  payload.ticket_types = Array.from({ length: 10 }, (_, index) => ({
    id: index + 1,
    name: `Ticket ${index + 1}`,
    sold_units: 1,
    available_units: 9,
    sold_percent: 10,
    display_variant: (index + 2) % 5,
  }))
  await store.fetchOverview(7, { force: true })
  const ticketHtml = await renderToString(
    createSSRApp(Overview, { overview: store.getOverview(7) }),
  )
  for (const [variant, count] of [2, 2, 2, 2, 2].entries()) {
    assert.equal(
      (ticketHtml.match(new RegExp(`data-variant="${variant}"`, 'g')) || []).length,
      count,
    )
  }
  payload.ticket_types.forEach((ticket) => {
    delete ticket.display_variant
  })
  await store.fetchOverview(7, { force: true })
  const fallbackHtml = await renderToString(
    createSSRApp(Overview, { overview: store.getOverview(7) }),
  )
  assert.deepEqual(
    [...fallbackHtml.matchAll(/data-variant="(\d)"/g)].map((match) => Number(match[1])),
    [0, 1, 2, 3, 4, 0, 1, 2, 3, 4],
  )

  for (const [buyers, expected] of [
    [0, '\u2014'],
    [2, '0.00'],
  ]) {
    const averageHtml = await renderToString(
      createSSRApp(Overview, {
        overview: { ...fixture(7), buyers: { unique_buyers: buyers, average_spend_minor: 0 } },
      }),
    )
    const averageCard = averageHtml.split('On average, each buyer spent')[1].split('</article>')[0]
    assert.ok(averageCard.includes(expected), 'No buyers and zero-spend buyers remain distinct')
    if (buyers === 0) assert.ok(!averageCard.includes('0.00'))
  }

  payload = fixture(8, 'USD')
  await store.fetchOverview(8)
  html = await summary()
  assert.ok(
    html.includes('US$1,234.56') && !html.includes('₦1,500.01'),
    'Event and currency remain scoped',
  )
  payload.sales = {}
  payload.traffic = {}
  payload.revenue.total_minor = null
  payload.metrics.by_currency[0].ticket_revenue_minor = null
  payload.metrics.by_currency[0].financial_review_items = 1
  await store.fetchOverview(8, { force: true })
  html = await summary()
  assert.ok(html.includes('Not available') && html.includes('A payment is under review.'))
  assert.ok(!html.includes('US$0.00'), 'Unknown revenue must not become zero')

  store.reset()
  assert.equal(store.getOverview(7), null)
  assert.equal(store.getOverview(8), null)
  failure = true
  await assert.rejects(store.fetchOverview(8), /Test network failure/)
  assert.equal(store.getOverview(8), null, 'A failed response does not invent summary figures')
  assert.equal(store.isOverviewLoading(8), false)
  failure = false
  payload = fixture(8)
  await store.fetchOverview(8)
  assert.ok((await summary()).includes('₦1,234.56'), 'A retry restores the server figures')
  console.log(
    'PASS: joined hero strip without duplicate summary, API/store wiring, exact money, event/currency isolation, cache invalidation, account reset, unknown values and failure recovery.',
  )
} finally {
  await server.close()
}
