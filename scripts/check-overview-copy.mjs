import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { createSSRApp } from 'vue'
import { renderToString } from '@vue/server-renderer'

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
try {
  const { default: component } = await server.ssrLoadModule(
    '/src/components/event-workspace/WorkspaceWeeklySnapshot.vue',
  )
  const render = (props = {}) =>
    renderToString(
      createSSRApp(component, {
        points: [],
        selectedWeek: '2026-11-30',
        currentWeek: '2026-11-30',
        previousWeekUnits: 2,
        details: { units_sold: 3 },
        ...props,
      }),
    )
  assert.match(await render(), /More than this time last week/)
  assert.match(await render({ details: { units_sold: 1 } }), /Fewer than this time last week/)
  assert.match(await render({ details: { units_sold: 2 } }), /Same as this time last week/)
  const all = await render({
    selectedWeek: 'all',
    hasSharingLinks: true,
    details: { units_sold: 3, discounts: [{ code: 'EXAMPLE', orders: 1, usage_limit: null }] },
  })
  for (const icon of ['discount', 'link']) {
    assert.ok(all.includes(`/icons/3d/${icon}.png`), `Weekly cards use the ${icon} emoji`)
  }
  for (const id of ['snapshot-discounts-title', 'snapshot-sources-title']) {
    assert.equal((all.match(new RegExp(`id="${id}"`, 'g')) || []).length, 1)
  }
  const soldCard = all.slice(
    all.indexOf('class="panel snapshot-card snapshot-metric"'),
    all.indexOf('class="snapshot-period-label"'),
  )
  assert.ok(!soldCard.includes('rh-auth-emoji') && !soldCard.includes('snapshot-card-heading'))
  assert.match(all, /Your ticket sales so far/)
  assert.doesNotMatch(all, /More than last week|Fewer than last week|Same as last week/)
  assert.match(await render({ details: {} }), /Not available/)
  assert.match(
    await render({ details: { units_sold: 0 } }),
    /snapshot-number[^>]*>[\s\S]*?money-amount-label[^>]*>0<\/span>/,
  )
  const discounts = await render({
    details: {
      units_sold: 1,
      discounts: [
        { code: 'FINITE', orders: 1, usage_limit: 100 },
        { code: 'UNLIMITED', orders: 1, usage_limit: null },
      ],
    },
  })
  assert.match(discounts, /1 sale/)
  assert.match(discounts, /Uses left not available/)
  assert.match(discounts, /Unlimited uses/)
  assert.doesNotMatch(discounts, /99 left|99 uses left/)
  assert.doesNotMatch(
    await render({ details: { units_sold: 0 } }),
    /id="snapshot-discounts-title"|id="snapshot-sources-title"/,
  )
  assert.match(await render({ error: 'Please try again.' }), /role="alert"/)
  const navigation = await server.ssrLoadModule(
    '/src/components/event-workspace/overviewNavigation.js',
  )
  assert.equal(
    navigation.overviewNavigationPlan({ view: 'edit', tab: 'tickets' }).steps.at(-1).cue,
    'tickets',
  )
  console.log(
    'PASS Overview copy: comparisons, all time, zero, missing data, discount limits, failure and ticket navigation',
  )
} finally {
  await server.close()
}
