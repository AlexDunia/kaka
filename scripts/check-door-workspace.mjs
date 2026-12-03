import assert from 'node:assert/strict'
import { createSSRApp } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createServer } from 'vite'

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
globalThis.location = new URL('http://localhost:5174/')
const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: 'custom',
})
try {
  const { default: Door } = await server.ssrLoadModule(
    '/src/components/event-workspace/WorkspaceDoorCheckin.vue',
  )
  const { default: api } = await server.ssrLoadModule('/src/api/axios.js')
  const requests = []
  api.get = async (url, config) => {
    requests.push({ url, params: config?.params })
    return { data: { data: [], current_page: 1, last_page: 1, total: 0 } }
  }
  async function capture(query = '', hasMovement = true, hasName = true) {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/:pathMatch(.*)*', component: { render: () => null } }],
    })
    await router.push(`/dashboard/events/31?view=checkin${query}`)
    let state
    const app = createSSRApp(Door, {
      eventId: 31,
      overview: {
        event: { id: 31, title: 'Sample event', phase: 'ended', timezone: 'Africa/Lagos' },
        ticket_types: [
          { id: 9, name: 'General admission' },
          { id: 10, name: 'VIP' },
        ],
      },
    })
    app.use(createPinia()).use(router)
    app.mixin({
      created() {
        if (this.$.type.__name !== Door.__name) return
        state = this.$.setupState
        state.model.entrances.value = [
          { id: 7, name: 'Main entrance', active: true, contacts: [], aliases: [] },
          { id: 8, name: 'Side entrance', active: true, contacts: [], aliases: [] },
        ]
        state.active = true
        state.model.context.value = {
          role: 'owner',
          summary: {
            has_entries: hasMovement,
            latest_entry: hasMovement
              ? {
                  attendee_name: hasName ? 'Sample guest' : null,
                  count: 1,
                  occurred_at: '2026-11-30T16:10:27Z',
                }
              : null,
            totals: {
              guests: 41,
              checked_in: hasMovement ? 1 : 0,
              inside_now: hasMovement ? 1 : 0,
              not_arrived: hasMovement ? 40 : 41,
            },
          },
        }
        state.model.guests.value = hasName
          ? [
              {
                id: '1',
                ticketPublicId: 'TICKET-1',
                name: 'Sample guest',
                email: 'guest@example.com',
                entries: 1,
                inside: true,
                type: 'VIP',
              },
            ]
          : []
        state.model.movements.value = hasMovement
          ? [
              {
                id: 'TICKET-1',
                kind: 'in',
                count: 1,
                at: '2026-11-30T16:10:27Z',
                entrance: 'Main entrance',
              },
            ]
          : []
        state.model.attendeePage.value.total = 41
      },
    })
    return {
      html: (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' '),
      state,
    }
  }
  const main = await capture()
  assert.match(main.html, /Scan a guest ticket/)
  assert.match(main.html, /Sample guest checked in at 5:10 p.m./)
  assert.match(main.html, /Sample guest/)
  assert.match(main.html, /30 Nov 2026/)
  assert.match(main.html, /<strong>41<\/strong>/)
  assert.doesNotMatch(
    main.html,
    /This is your door check-in|Allow re-entry after an exit|No arrivals yet/,
  )
  assert.match(main.html, /All ticket types/)
  assert.match(main.html, /All entrances/)
  assert.match(main.html, /1 of 41 matching guests/)
  assert.doesNotMatch(
    main.html,
    /Event ended|Guest counts cover this page|Scan a ticket to check in your guest|See who has arrived and who is still to come/,
  )
  assert.match(main.html, /<header[^>]*rh-dc-activity-head rh-card-heading/)
  main.state.search = 'Ada'
  main.state.ticketType = '10'
  main.state.status = 'inside'
  main.state.entranceFilter = '8'
  await main.state.model.loadAttendees(main.state.guestFilters(2))
  const last = requests.at(-1)
  assert.match(last.url, /\/attendees$/)
  assert.equal(last.params.page, 2)
  assert.equal(last.params.ticket_type_id, '10')
  assert.equal(last.params.entrance_id, '8')
  assert.equal(last.params.arrival_status, 'inside')
  assert.equal(last.params.q, 'Ada')
  main.state.ticketType = 'all'
  main.state.status = 'all'
  main.state.entranceFilter = 'all'
  await main.state.model.loadAttendees(main.state.guestFilters())
  assert.equal(requests.at(-1).params.ticket_type_id, undefined)
  assert.equal(requests.at(-1).params.entrance_id, undefined)
  assert.equal(requests.at(-1).params.arrival_status, undefined)
  const unknownName = await capture('', true, false)
  assert.match(unknownName.html, /A guest checked in/)
  assert.doesNotMatch(unknownName.html, /No check-ins on this history page/)
  const noArrivals = await capture('', false, false)
  assert.match(noArrivals.html, /No one has checked in yet/)
  assert.doesNotMatch(
    noArrivals.html,
    /aria-label="Check-in totals"|id="rh-dc-activity-title"|rh-dc-movements/,
  )
  const entrances = await capture('&tab=entrances')
  assert.match(entrances.html, /Your entrances/)
  assert.match(entrances.html, /Add entrance/)
  assert.match(entrances.html, /Main entrance/)
  console.log(
    'PASS: scan hero, latest check-in identity, empty history, entrance view, combined server filters, pagination, and clearing filters',
  )
} finally {
  await server.close()
}
