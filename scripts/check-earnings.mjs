import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { createSSRApp } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { createPinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'

globalThis.localStorage = { getItem: () => null, setItem() {} }
const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
})
try {
  const { default: Earnings } = await server.ssrLoadModule(
    '/src/components/event-workspace/WorkspaceEarnings.vue',
  )
  const { buildEarnings } = await server.ssrLoadModule(
    '/src/components/event-workspace/earningsModel.js',
  )
  const overview = {
    event: { id: 42, title: 'Reporting test', ticket_mode: 'paid', timezone: 'Africa/Lagos' },
    revenue: { currency: 'NGN', total_minor: 10000 },
    sales: { units_sold: 1, capacity_units: 20, available_units: 19, sold_percent: 5 },
    ticket_types: [
      {
        id: 1,
        name: 'Table',
        sold_units: 1,
        price_minor: 10000,
        revenue_minor: 10000,
        seller_net_minor: 9000,
      },
    ],
    metrics: {
      by_currency: [
        {
          currency: 'NGN',
          retained_product_units: 1,
          seller_net_minor: 9000,
          ticket_revenue_minor: 10000,
        },
      ],
    },
    reporting: {
      discount_summary: [{ currency: 'NGN', retained_product_units: 1, seller_net_minor: 9000 }],
      social_summary: [],
    },
    sources: [
      {
        source_code: 'ig',
        label: 'Instagram',
        units_sold: 1,
        revenue_minor: 10000,
        seller_net_minor: 9000,
      },
    ],
  }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:pathMatch(.*)*', component: { render: () => null } }],
  })
  await router.push('/dashboard/events/42?view=payout')
  const samples = []
  let html
  for (let i = 0; i < 12; i++) {
    const app = createSSRApp(Earnings, { overview, eventId: 42 })
    app.use(createPinia()).use(router)
    const start = performance.now()
    html = await renderToString(app)
    if (i > 1) samples.push(performance.now() - start)
  }
  samples.sort((a, b) => a - b)
  console.log(
    'REPORTING SSR',
    JSON.stringify({
      medianMs: +samples[5].toFixed(3),
      bytes: Buffer.byteLength(html),
      samples: samples.length,
    }),
  )
  if (!process.env.REPORT_BASELINE) {
    const model = buildEarnings({ overview })
    assert.equal(model.stats().paid, 9000)
    assert.equal(model.stats({ tier: '1' }).paid, 9000)
    assert.equal(model.stats({ channel: 'ig' }).paid, 9000)
    assert.equal(model.discount.count, 1)
    assert.equal(model.discount.paid, 9000)
    assert.equal(model.social.paid, 0)
    assert.equal(
      buildEarnings({ overview: { ...overview, reporting: undefined } }).social.paid,
      null,
    )
    assert.equal(
      buildEarnings({
        overview: {
          ...overview,
          metrics: { by_currency: [{ currency: 'NGN', seller_net_minor: null }] },
        },
      }).stats().paid,
      null,
    )
    const { earningsFilters } = await server.ssrLoadModule(
      '/src/components/event-workspace/earningsModel.js',
    )
    assert.deepEqual(
      earningsFilters(
        {
          tier: '1',
          code: 'REPORT',
          source: 'ig',
          person: 'buyer@example.com',
          week: '2026-12-07',
        },
        overview,
      ),
      {
        ticket_type_id: 1,
        code: 'REPORT',
        channel: 'ig',
        buyer: 'buyer@example.com',
        week: '2026-12-07',
      },
    )
    assert.equal(earningsFilters({ tier: 'unknown' }, overview).ticket_type_id, -1)
    assert.match(html, /Earnings by ticket type/)
    const { default: Overview } = await server.ssrLoadModule(
      '/src/components/event-workspace/WorkspaceOverview.vue',
    )
    const renderOverview = (group) =>
      renderToString(
        createSSRApp(Overview, {
          overview: { ...overview, metrics: { by_currency: [group] } },
        }),
      )
    for (const [flags, explanation] of [
      [{ unverified_payment_items: 1 }, 'Payment verification is incomplete.'],
      [{ financial_review_items: 1 }, 'A payment is under review.'],
      [{ legacy_refund_amounts_unknown: true }, 'A historical refund amount is unconfirmed.'],
    ]) {
      const output = await renderOverview({
        currency: 'NGN',
        ticket_revenue_minor: null,
        recorded_charge_minor: 125000,
        ...flags,
      })
      assert.ok(output.includes(explanation))
      assert.match(output, /Recorded purchases: ₦1,250\.00/)
      assert.match(output, /Not available/)
    }
    const confirmed = await renderOverview({ currency: 'NGN', ticket_revenue_minor: 10000 })
    assert.match(confirmed, /From ticket sales/)
    assert.doesNotMatch(confirmed, /Payment verification is incomplete|Recorded purchases:/)
    const traffic = await renderToString(
      createSSRApp(Overview, {
        overview: {
          ...overview,
          generated_at: '2026-12-09T10:00:00Z',
          traffic: { page_views: 6, unique_visitors: 1, includes_legacy_views: true },
        },
      }),
    )
    assert.doesNotMatch(traffic, /All time · Updated|datetime="2026-12-09T10:00:00Z"/)
    assert.doesNotMatch(traffic, /recognised visitors?|Earlier views were grouped hourly/)
    console.log(
      'PASS authoritative financial values, unknown states and earnings drill-down filters',
    )
  }
} finally {
  await server.close()
}
