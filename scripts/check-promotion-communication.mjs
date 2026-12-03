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
  const notifications = createSSRApp(Notifications, { event: overview.event, overview })
  notifications.mixin({
    created() {
      if (this.$.type.__name === Notifications.__name) notificationState = this.$.setupState
    },
  })
  await renderToString(notifications)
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
