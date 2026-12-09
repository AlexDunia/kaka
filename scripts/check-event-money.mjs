import assert from 'node:assert/strict'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { createServer } from 'vite'
import { formatMoneyMinor } from '../src/utils/dashboardFormat.js'

const full = (minor, currency = 'NGN') => formatMoneyMinor(minor, currency, { fractionDigits: 2 })
assert.equal(full(1966587), '₦19,665.87')
assert.equal(full(920000000), '₦9,200,000.00')
assert.equal(full(10000000087), '₦100,000,000.87')
assert.equal(full(0), '₦0.00')
assert.equal(full(-87), '-₦0.87')
assert.equal(full(12345, 'USD'), 'US$123.45')
assert.equal(
  formatMoneyMinor(1966587),
  '₦19,666',
  'Existing non-event formatting remains compatible',
)

const server = await createServer({
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: 'custom',
})
const originalStyle = globalThis.getComputedStyle
try {
  const { default: Money } = await server.ssrLoadModule('/src/components/MoneyAmount.vue')
  const render = (text, fit = false) => renderToString(createSSRApp(Money, { text, fit }))
  const html = await render(full(1966587), true)
  assert.match(html, /money-amount-label[^>]*>₦19,665\.87</)
  assert.match(html, /money-amount-fraction[^>]*>\.87</)
  assert.match(html, /aria-hidden="true"/)
  assert.doesNotMatch(html, /[0-9]M|[0-9]K/)
  for (const text of ['••••••', 'Not yet known', 'Free', '—']) {
    const fallback = await render(text)
    assert.ok(fallback.includes(text))
    assert.doesNotMatch(fallback, /class="money-amount-fraction"/)
  }

  // Exercise real component measurement with controlled layout dimensions.
  globalThis.getComputedStyle = () => ({ fontSize: '20px' })
  for (const [available, natural] of [
    [160, 95],
    [120, 210],
    [75, 350],
    [240, 350],
  ]) {
    const app = createSSRApp(Money, { text: full(10000000087), fit: true })
    app.mixin({
      created() {
        if (this.$.type.__name !== 'MoneyAmount') return
        const state = this.$.setupState
        state.container = { clientWidth: available }
        const figure = {
          style: {},
          get scrollWidth() {
            return (natural * Number.parseFloat(this.style.fontSize || '20')) / 20
          },
        }
        state.figure = figure
        state.measure()
        assert.ok(
          figure.scrollWidth <= available,
          'Full amount stays within its measured container',
        )
        if (natural <= available)
          assert.equal(figure.style.fontSize, '20px', 'Short values retain the heading size')
        state.container.clientWidth = 500
        state.measure()
        assert.equal(figure.style.fontSize, '20px', 'A wider container restores the normal size')
      },
    })
    await renderToString(app)
  }
  console.log(
    'PASS: exact full amounts, smaller fractional digits, hidden/unknown states, constrained fitting and resize recovery.',
  )
} finally {
  globalThis.getComputedStyle = originalStyle
  await server.close()
}
