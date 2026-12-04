import assert from 'node:assert/strict'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { createServer } from 'vite'

const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: 'custom',
})
try {
  const { default: Snapshot } = await server.ssrLoadModule(
    '/src/components/event-workspace/WorkspaceWeeklySnapshot.vue',
  )
  const render = (details, props = {}) =>
    renderToString(
      createSSRApp(Snapshot, {
        points: [],
        details,
        discountsHref: '/discounts',
        createDiscountHref: '/discounts/create',
        sharingLinksHref: '/links',
        ...props,
      }),
    )
  const empty = await render({ units_sold: 0, discounts: [], sources: [] })
  assert.match(empty, /You have no discount codes yet/)
  assert.match(empty, /Create discount code/)
  assert.match(empty, /No links yet/)
  assert.doesNotMatch(empty, /scope="row"/)
  const unused = await render(
    {
      units_sold: 0,
      discounts: [{ code: 'UNUSED', orders: 0 }],
      sources: [{ label: 'Unused link', units_sold: 0 }],
    },
    { hasSharingLinks: true },
  )
  assert.match(unused, /No discount codes were used for this period/)
  assert.match(unused, /No sales from your links this period/)
  assert.match(unused, /Go to discount codes/)
  assert.match(unused, /Go to sharing links/)
  assert.doesNotMatch(unused, /UNUSED|Unused link|scope="row"|Create discount code/)
  const data = {
    units_sold: 3,
    discounts: [
      { code: 'USED', orders: 2 },
      { code: 'ZERO', orders: 0 },
    ],
    sources: [
      { label: 'Active link', units_sold: 3 },
      { label: 'Unused link', units_sold: 0 },
    ],
  }
  const active = await render(data, { hasSharingLinks: true })
  assert.match(active, /USED/)
  assert.match(active, /Active link/)
  assert.match(active, /2 orders/)
  assert.match(active, /3 tickets/)
  assert.doesNotMatch(active, /ZERO|Unused link|No discount codes|No sales from|No links yet/)
  const bounded = await render({
    units_sold: 30,
    discounts: Array.from({ length: 6 }, (_, i) => ({ code: `CODE${i}`, orders: 6 - i })),
    sources: Array.from({ length: 6 }, (_, i) => ({ label: `Link ${i}`, units_sold: 6 - i })),
  })
  assert.equal((bounded.match(/scope="row"/g) || []).length, 8)
  assert.doesNotMatch(bounded, /CODE4|Link 4/)
  const loading = await render(data, { loading: true })
  assert.match(loading, /From your discount codes/)
  assert.match(loading, /From your sharing links/)
  assert.equal((loading.match(/rh-skeleton-rows/g) || []).length, 2)
  assert.doesNotMatch(loading, /USED|Active link|No discount codes|No links yet/)
  const failed = await render(data, { error: 'Please try again.' })
  assert.match(failed, /role="alert"/)
  assert.match(failed, /Try again/)
  assert.doesNotMatch(failed, /scope="row"/)
  const recovered = await render(data)
  assert.match(recovered, /USED/)
  assert.doesNotMatch(recovered, /role="alert"/)
  const free = await render(
    { units_sold: 0, sources: [], discounts: [] },
    { hasSharingLinks: true, isFree: true },
  )
  assert.match(free, /No registrations from your links this period/)
  assert.match(free, /places registered/)
  console.log(
    'PASS: absent, unused, active and mixed discount/link states; bounded rows; loading; failure/recovery; free events.',
  )
} finally {
  await server.close()
}
