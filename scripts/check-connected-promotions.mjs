import assert from 'node:assert/strict'
import axios from 'axios'
import { createRenderer, createSSRApp, h, nextTick, reactive, ssrContextKey } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createServer } from 'vite'

const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: 'custom',
})
try {
  const api = (await server.ssrLoadModule('/src/api/axios.js')).default
  const { default: Inbox } = await server.ssrLoadModule(
    '/src/components/event-workspace/WorkspaceNotifications.vue',
  )
  const { default: Report } = await server.ssrLoadModule(
    '/src/components/event-workspace/WorkspacePromoterReport.vue',
  )
  const router = createRouter({
    history: createMemoryHistory('/kaka/'),
    routes: [{ path: '/dashboard/events/:id', component: {} }],
  })
  await router.push('/dashboard/events/31?view=share&promoter_id=77')
  const row = {
    id: 41,
    event_id: 31,
    title: '<script>private facts</script>',
    body: '12 retained ticket units.',
    created_at: '2030-06-01T12:00:00Z',
    read_at: null,
    action: { label: 'View report', route: '/dashboard/events/31?view=share&promoter_id=77' },
  }
  const metrics = {
    period: { lifetime: true },
    by_currency: [
      {
        currency: 'NGN',
        retained_product_units: 12,
        orders: 1,
        ticket_revenue_minor: 108000000,
        discounts_minor: 12000000,
      },
    ],
  }
  const report = {
    promoter: { id: 77, name: '<img src=x onerror=alert(1)>' },
    combined: metrics,
    link: metrics,
    discount: metrics,
    links: {
      data: [{ id: 9, label: 'Campus link', by_currency: metrics.by_currency }],
      current_page: 1,
      last_page: 2,
    },
    codes: { data: [], current_page: 1, last_page: 1 },
  }
  const calls = []
  let fail = false,
    delayedNames,
    holdNames = false,
    delayedInbox,
    holdInbox = false
  axios.defaults.adapter = async (config) => ({ config, status: 204, data: {} })
  api.defaults.adapter = async (config) => {
    calls.push(config)
    if (fail) throw { response: { status: 503 } }
    let data
    if (config.url.endsWith('unread-count')) data = { data: { unread_count: row.read_at ? 0 : 1 } }
    else if (config.url.endsWith('/read')) {
      row.read_at = '2030-06-01T12:01:00Z'
      data = { data: { ...row } }
    } else if (config.url.endsWith('read-all')) {
      row.read_at = '2030-06-01T12:02:00Z'
      data = { data: {} }
    } else if (config.url.endsWith('/notifications')) {
      if (holdInbox)
        await new Promise((resolve) => {
          delayedInbox = resolve
        })
      data = {
        data: [{ ...row }],
        meta: { next_cursor: config.params.cursor ? null : 'next-page' },
      }
    } else if (config.url.endsWith('/report')) data = { data: report }
    else if (config.url.endsWith('/promoters')) {
      if (holdNames)
        await new Promise((resolve) => {
          delayedNames = resolve
        })
      data = { data: [{ id: 1, name: 'Another owner' }], current_page: 1, last_page: 2 }
    } else throw new Error(`Unexpected request ${config.url}`)
    return { config, status: 200, data }
  }
  const renderer = createRenderer({
    createComment: () => ({}),
    insert() {},
    remove() {},
    parentNode() {},
    nextSibling() {},
    createElement: () => ({}),
    createText: () => ({}),
    setText() {},
    setElementText() {},
    patchProp() {},
  })
  const mount = (Component, props) => {
    const original = Component.render
    Component.render = () => null
    let state
    const app = renderer.createApp({ render: () => h(Component, props) })
    app.use(router).provide(ssrContextKey, {})
    app.mixin({
      created() {
        if (this.$.type === Component) state = this.$.setupState
      },
    })
    app.mount({})
    Component.render = original
    return { app, state }
  }
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0))
  const inbox = mount(Inbox, { event: { id: 31 }, overview: {} })
  await settle()
  assert.equal(calls.length, 1, 'Only the unread count is fetched at mount')
  await inbox.state.loadUpdates()
  assert.equal(inbox.state.updates[0].id, 41)
  assert.equal(calls.at(-2).params.event_id, 31)
  await inbox.state.loadUpdates(true)
  assert.equal(inbox.state.updates.length, 1, 'Overlapping pages do not duplicate rows')
  fail = true
  await inbox.state.markRead(inbox.state.updates[0])
  assert.equal(inbox.state.updates[0].read_at, null, 'A failed write does not invent read state')
  assert.ok(inbox.state.inboxError)
  fail = false
  await inbox.state.markRead(inbox.state.updates[0])
  assert.equal(inbox.state.updates[0].read_at, '2030-06-01T12:01:00Z')
  assert.equal(inbox.state.unread, 0)
  await inbox.state.markAllRead()
  const markAll = calls.find((c) => c.url.endsWith('read-all'))
  assert.deepEqual(JSON.parse(markAll.data), { event_id: 31, through_id: 41 })
  assert.equal(inbox.state.safeAction({ action: { route: 'https://evil.invalid' } }), null)
  assert.match(router.resolve(inbox.state.safeAction(row)).href, /^\/kaka\/dashboard/)
  const countBefore = calls.length
  await settle()
  assert.equal(calls.length, countBefore, 'No polling follows an idle inbox')
  holdInbox = true
  const late = inbox.state.loadUpdates()
  await settle()
  inbox.app.unmount()
  delayedInbox()
  await late
  holdInbox = false
  await router.push('/dashboard/events/31?view=share&promoter_id=77')

  holdNames = true
  const props = reactive({ eventId: 31 })
  const promoter = mount(Report, props)
  await settle()
  assert.ok(
    promoter.state.report,
    JSON.stringify({
      error: promoter.state.error,
      calls: calls.map((c) => c.url),
      query: router.currentRoute.value.query,
    }),
  )
  assert.equal(promoter.state.report.promoter.id, 77)
  delayedNames()
  await settle()
  assert.ok(
    promoter.state.promoters.some((p) => p.id === 77),
    'A late names page retains the selected historical owner',
  )
  holdNames = false
  const destination = promoter.state.detail('link', { id: 9 })
  assert.equal(destination.query.promoter_id, '77')
  assert.equal(destination.query.link_id, 9)
  assert.equal(destination.query.attribution, 'link')
  fail = true
  await promoter.state.load()
  assert.equal(promoter.state.report, null)
  assert.ok(promoter.state.error)
  fail = false
  await promoter.state.load()
  assert.equal(promoter.state.report.combined.by_currency[0].ticket_revenue_minor, 108000000)
  await router.push({
    path: '/dashboard/events/31',
    query: {
      view: 'share',
      promoter_id: 77,
      currency: 'NGN',
      from_at: '2030-06-01T11:00:00Z',
      until_at: '2030-06-01T13:00:00Z',
    },
  })
  await nextTick()
  await settle()
  assert.equal(
    calls.findLast((c) => c.url.endsWith('/report')).params.from_at,
    '2030-06-01T11:00:00Z',
  )
  promoter.app.unmount()
  await router.push('/dashboard/events/31?view=share&promoter_id=77')
  const ssr = createSSRApp(Report, { eventId: 31 })
  ssr.use(router)
  ssr.mixin({
    created() {
      if (this.$.type.__name === Report.__name) {
        this.$.setupState.report = report
        this.$.setupState.loading = false
      }
    },
  })
  const html = await renderToString(ssr)
  assert.match(html, /Sales through your promoters/)
  assert.match(html, /<label[\s\S]*?<select/)
  assert.match(html, /href="\/kaka\/dashboard/)
  assert.doesNotMatch(html, /<img src=x/)
  assert.match(html, /Combined sales/)
  const freeReport = structuredClone(report)
  for (const mode of ['combined', 'link', 'discount']) {
    freeReport[mode].by_currency.forEach((row) => {
      row.ticket_revenue_minor = 0
      row.discounts_minor = 0
    })
  }
  const freeApp = createSSRApp(Report, { eventId: 31, free: true })
  freeApp.use(router)
  freeApp.mixin({
    created() {
      if (this.$.type.__name === Report.__name) {
        this.$.setupState.report = freeReport
        this.$.setupState.loading = false
      }
    },
  })
  const freeHtml = await renderToString(freeApp)
  assert.match(freeHtml, /Registrations through your promoters/)
  assert.match(freeHtml, /view=attendees/)
  assert.doesNotMatch(freeHtml, /View purchases/)
  const { connectedReportFilters } = await server.ssrLoadModule(
    '/src/components/event-workspace/earningsModel.js',
  )
  assert.deepEqual(
    connectedReportFilters({
      promoter_id: 77,
      attribution: 'link',
      link_id: 9,
      from_at: '2030-06-01T11:00:00Z',
      until_at: '2030-06-01T13:00:00Z',
    }),
    {
      promoter_id: '77',
      attribution: 'link',
      link_id: '9',
      from_at: '2030-06-01T11:00:00Z',
      until_at: '2030-06-01T13:00:00Z',
    },
  )
  console.log(
    'PASS: durable inbox, server-confirmed read state, retry, pagination, no polling, teardown, promoter filters, response races, accessible labels and base-aware navigation.',
  )
} finally {
  await server.close()
}
