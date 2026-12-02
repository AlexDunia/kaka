import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { parse as parseSfc } from '@vue/compiler-sfc'
import { parse as parseTemplate } from '@vue/compiler-dom'
import postcss from 'postcss'

const css = postcss.parse(fs.readFileSync('src/styles/workspace-card-headings.css', 'utf8'))
const rule = (selector) =>
  css.nodes.find((node) => node.type === 'rule' && node.selector === selector)
const declaration = (selector, property) =>
  rule(selector)?.nodes.find((node) => node.prop === property)
const base = '#app .event-workspace .content .rh-card-heading'
assert.equal(declaration(base, 'padding-block').value, 'var(--ds-space-24)')
assert.equal(
  declaration(base, 'padding-block').important,
  true,
  'Legacy padding cannot make header insets unequal',
)
assert.equal(declaration(`${base} :is(h2, h3, h4)`, 'margin').value, '0')
assert.equal(
  declaration(`${base} :is(h2, h3, h4)`, 'margin').important,
  true,
  'Global important heading margins must not return',
)
assert.equal(declaration(`${base} p`, 'margin').value, '0')
assert.equal(declaration(`${base} p`, 'margin').important, true)
assert.equal(declaration(`${base} :is(h2, h3, h4) + p`, 'margin-top').value, 'var(--ds-space-8)')
assert.equal(declaration(`${base} :is(h2, h3, h4) + p`, 'margin-top').important, true)
assert.equal(declaration(`${base}--plain`, 'padding').value, '0')
assert.equal(declaration(`${base}--plain`, 'background').value, 'transparent')
css.walkDecls((decl) =>
  assert.notEqual(
    decl.prop,
    'padding-bottom',
    'Header vertical padding must have one symmetric owner',
  ),
)
const main = fs.readFileSync('src/main.js', 'utf8')
assert.ok(
  main.indexOf("import './styles/workspace-card-headings.css'") >
    main.indexOf("import './styles/authenticated-layout.css'"),
)

// Compare header bleed to the actual legacy body inset at each relevant breakpoint.
const reference = postcss.parse(fs.readFileSync('src/assets/event-workspace/reference.css', 'utf8'))
const activeAt = (node, width) => {
  const max = node.parent.type === 'atrule' && node.parent.params.match(/max-width:\s*(\d+)px/)
  return !max || width <= Number(max[1])
}
for (const width of [1440, 1050, 800, 760, 650, 600, 375]) {
  for (const [name, exact] of [
    ['rh35-detail-panel', '.event-workspace [data-route="discount-detail"] .rh35-detail-panel'],
    ['rhe-card', '.event-workspace .rhe-card'],
    ['rh33-card-pad', '.event-workspace [data-route="promote"] .rh33-card-pad'],
    ['rh-v26-visit-card', '.event-workspace .rh-v26-visit-card'],
    ['rh-dc-manage-module', '.event-workspace [data-route="checkin"] .rh-dc-manage-module'],
  ]) {
    let bodyInset
    reference.walkRules((node) => {
      if (
        !activeAt(node, width) ||
        !node.selector.split(',').some((selector) => selector.trim() === exact)
      )
        return
      for (const decl of node.nodes)
        if (decl.prop === 'padding') {
          const values = decl.value.split(/\s+/)
          bodyInset = values[1] || values[0]
        }
    })
    let headingInset
    css.walkRules((node) => {
      if (!activeAt(node, width) || !node.selector.includes(`.${name}`)) return
      for (const decl of node.nodes)
        if (decl.prop === '--rh-card-heading-inset') headingInset = decl.value
    })
    assert.equal(
      headingInset,
      bodyInset,
      `${name}: header and body insets must match at ${width}px`,
    )
  }
}

const expectedWrappers = new Set([
  'overview-card-heading',
  'rh-module-title',
  'rh-v25-card-header',
  'rh29-section-card-head',
  'rh-dc-activity-head',
  'rh-sharing-header',
  'rhe-section-head',
  'rh-v19-table-heading',
  'rh33-section-heading',
])
const cardParents = new Set([
  'rh-module',
  'rhe-card',
  'rh35-detail-panel',
  'rh-v26-visit-card',
  'rh-v26-activity-card',
  'rh-dc-qr-card',
  'rh29-next-card',
])
let headers = 0
const files = new Set()
for (const name of fs
  .readdirSync('src/components/event-workspace')
  .filter((name) => name.endsWith('.vue'))) {
  const source = fs.readFileSync(path.join('src/components/event-workspace', name), 'utf8')
  const template = parseSfc(source).descriptor.template?.content
  if (!template) continue
  const classes = (node) =>
    new Set(
      (
        node.props?.find((prop) => prop.type === 6 && prop.name === 'class')?.value?.content || ''
      ).split(/\s+/),
    )
  function visit(node, parent = {}) {
    if (node.type === 1) {
      const names = classes(node)
      if ([...expectedWrappers].some((name) => names.has(name)))
        assert.ok(names.has('rh-card-heading'), `${name}: existing card header was missed`)
      if (names.has('rh-card-heading')) {
        headers++
        files.add(name)
      }
      if (/^h[23]$/.test(node.tag) && [...cardParents].some((name) => classes(parent).has(name))) {
        // A featured event's actual name is content, not a UI card-header label.
        assert.ok(
          name === 'WorkspaceEvents.vue' && classes(parent).has('rh29-next-card'),
          `${name}: ungrouped card title ${node.loc.source}`,
        )
      }
    }
    for (const child of node.children || []) visit(child, node)
  }
  visit(parseTemplate(template))
}
assert.ok(headers >= 35 && files.size >= 15, 'All workspace card families need coverage')
const overviewStyle = parseSfc(
  fs.readFileSync('src/components/event-workspace/WorkspaceOverview.vue', 'utf8'),
)
  .descriptor.styles.map((style) => style.content)
  .join('\n')
assert.doesNotMatch(
  overviewStyle,
  /\.overview-card-heading\s*\{/,
  'Overview must consume the shared style instead of owning another header rule',
)
const discounts = fs.readFileSync(
  'src/components/event-workspace/WorkspaceDiscountCodes.vue',
  'utf8',
)
assert.doesNotMatch(
  discounts,
  /margin: 0 0 var\(--ds-space-8\) !important/,
  'Discount title margin must not compete with header spacing',
)
console.log(
  `PASS: ${headers} card/section header groups across ${files.size} workspace components; symmetric padding, margin resets, title/description gap, responsive variants and scope`,
)
