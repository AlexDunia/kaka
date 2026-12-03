import assert from 'node:assert/strict'
import { createSSRApp } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createServer } from 'vite'

globalThis.localStorage = { getItem: () => null, setItem() {} }
globalThis.location = new URL('http://localhost:5174/')
const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: 'custom',
})
try {
  const { default: Promote } = await server.ssrLoadModule(
    '/src/components/event-workspace/WorkspacePromote.vue',
  )
  const { default: Notifications } = await server.ssrLoadModule(
    '/src/components/event-workspace/WorkspaceNotifications.vue',
  )
  const overview = {
    event: { id: 31, title: 'Campus Talk', ticket_mode: 'paid' },
    revenue: { currency: 'NGN' },
    promotion_performance: {
      discounts: [
        { id: 1, code: 'SYDNEY', partner: 'Sydney', purchases: 2, revenue_minor: 200000 },
      ],
    },
  }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { name: 'event-details', path: '/events/:id/:slug', component: { render: () => null } },
      { path: '/:pathMatch(.*)*', component: { render: () => null } },
    ],
  })
  await router.push('/dashboard/events/31?view=share')
  let state
  const app = createSSRApp(Promote, { eventId: 31, overview })
  app.use(router)
  app.mixin({
    created() {
      if (this.$.type.__name === Promote.__name) {
        state = this.$.setupState
        state.links = [
          {
            label: 'WhatsApp',
            source_code: 'wa',
            buyers: 20,
            unique_visitors: 100,
            conversion_percent: 20,
          },
          {
            label: 'Instagram',
            source_code: 'ig',
            buyers: 5,
            unique_visitors: 10,
            conversion_percent: 50,
          },
          {
            label: 'Email',
            source_code: 'email',
            buyers: 3,
            unique_visitors: 6,
            conversion_percent: 50,
          },
        ]
      }
    },
  })
  const html = await renderToString(app)
  assert.equal(state.topLink, 'WhatsApp')
  assert.deepEqual(
    state.highestConverting.map((link) => link.label),
    ['Instagram', 'Email'],
  )
  assert.match(html, /Highest converting/)
  assert.match(html, /50% of tracked visitors bought tickets/)
  state.links = [{ label: 'Direct', buyers: 5, unique_visitors: 0, conversion_percent: 0 }]
  assert.equal(state.highestConverting.length, 0)
  let notificationState
  const openChanges = []
  const notifications = createSSRApp(Notifications, {
    event: overview.event,
    overview,
    onOpenChange: (open) => openChanges.push(open),
  })
  notifications.mixin({
    created() {
      if (this.$.type.__name === Notifications.__name) notificationState = this.$.setupState
    },
  })
  const notificationHtml = await renderToString(notifications)
  const closeControl = notificationHtml.match(
    /<button[^>]*aria-label="Close notifications"[\s\S]*?<\/button>/,
  )?.[0]
  assert.ok(closeControl)
  assert.match(closeControl, /<path d="m6 6 12 12M18 6 6 18"/)
  assert.doesNotMatch(closeControl, /<image|<img/)
  let closeCalls = 0
  notificationState.panel = {
    open: false,
    showModal() {
      this.open = true
    },
    close() {
      this.open = false
      closeCalls++
    },
    getBoundingClientRect: () => ({ left: 100, right: 400, top: 0, bottom: 600 }),
  }
  notificationState.toggle()
  assert.equal(notificationState.panel.open, true)
  notificationState.close()
  assert.equal(notificationState.panel.open, false, 'close immediately without a timer')
  assert.deepEqual(openChanges, [true, false])
  notificationState.toggle()
  notificationState.toggle()
  assert.equal(notificationState.panel.open, false, 'bell closes an open panel')
  notificationState.toggle()
  notificationState.closeFromBackdrop({ target: {}, clientX: 0, clientY: 0 })
  assert.equal(notificationState.panel.open, true, 'content clicks must not close the panel')
  notificationState.closeFromBackdrop({ target: notificationState.panel, clientX: 0, clientY: 20 })
  assert.equal(notificationState.panel.open, false)
  assert.equal(closeCalls, 3)

  assert.match(
    notificationState.updates[0].title,
    /Your event, Campus Talk, has made .*2,000.*Sydney’s discount code/,
  )
  assert.match(notificationState.updates[0].text, /2 completed purchases/)
  assert.equal(
    notificationState.updates[0].time,
    undefined,
    'Cumulative totals must not invent a sale time',
  )
  assert.doesNotMatch(notificationState.updates[0].title, /ROI|return on investment/)
  console.log(
    'PASS: conversion rates differ from buyer volume, ties, missing visit data, and personalized server-backed sales summaries',
  )
} finally {
  await server.close()
}
