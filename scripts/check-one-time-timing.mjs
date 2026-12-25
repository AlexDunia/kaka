import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { createSSRApp } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { createMemoryHistory, createRouter } from 'vue-router'

const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
})
try {
  const { default: Timing } = await server.ssrLoadModule('/src/components/OneTimeEventTiming.vue')
  const { toLocalDateTimeString } = await server.ssrLoadModule('/src/utils/eventDateTime.js')
  const warnings = []
  async function render(props = {}) {
    let state
    const changes = []
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/', component: {} }],
    })
    await router.push('/')
    const app = createSSRApp(Timing, {
      ...props,
      'onUpdate:startsAt': (value) => changes.push(['start', value]),
      'onUpdate:endsAt': (value) => changes.push(['end', value]),
    })
    app.use(router)
    app.config.warnHandler = (message) => warnings.push(message)
    app.mixin({
      created() {
        if (this.$.type.__name === 'OneTimeEventTiming') state = this.$.setupState
      },
    })
    return { html: await renderToString(app), state, changes }
  }

  const empty = await render({
    minimumStart: new Date(2027, 0, 26, 12, 30),
    minimumEnd: new Date(2027, 0, 26, 12, 30),
  })
  assert.deepEqual(empty.changes, [], 'opening the page does not invent dates')
  assert.ok(empty.html.includes('Start date') && empty.html.includes('End date'))
  assert.ok(empty.html.includes('Start time') && empty.html.includes('End time'))
  for (const hidden of [
    '<dialog',
    'datetime-picker-modal',
    'Add date',
    'Customize this occurrence',
    'Add another time',
  ])
    assert.ok(!empty.html.includes(hidden))
  empty.state.toggle('start-date')
  empty.state.toggle('end-time')
  assert.equal(empty.state.openControl, 'end-time', 'only one dropdown can be open')
  empty.state.update('start', 'date', '2027-01-26')
  assert.equal(empty.changes.at(-1)[1], null, 'a date without a time cannot establish duration')
  empty.state.update('start', 'time', '12:00')
  assert.equal(empty.changes.at(-1)[1], null)
  assert.ok(empty.state.messages.start, 'future-start restriction remains enforced')
  empty.state.update('start', 'time', '18:00')
  assert.equal(toLocalDateTimeString(empty.changes.at(-1)[1]), '2027-01-26T18:00:00')
  assert.equal(empty.state.messages.start, '')
  assert.equal(empty.state.openControl, '')
  empty.state.sync('start', empty.changes.at(-1)[1])
  assert.equal(empty.state.fields.start.time, '18:00')

  const start = new Date(2027, 0, 26, 18)
  const end = new Date(2027, 0, 27, 22)
  const saved = await render({
    startsAt: start,
    endsAt: end,
    minimumEnd: new Date(2027, 0, 26, 18, 1),
  })
  assert.equal(saved.state.fields.start.date, '2027-01-26')
  assert.equal(saved.state.fields.end.date, '2027-01-27')
  assert.deepEqual(saved.changes, [], 'loading saved dates leaves their instants untouched')
  saved.state.update('end', 'time', '02:00')
  assert.equal(
    toLocalDateTimeString(saved.changes.at(-1)[1]),
    '2027-01-27T02:00:00',
    'overnight events keep their explicit end date',
  )
  saved.state.update('end', 'date', '2027-01-26')
  assert.equal(
    saved.changes.at(-1)[1],
    null,
    'invalid edits invalidate the old timestamp rather than showing stale duration',
  )
  saved.state.sync('end', null)
  assert.equal(
    saved.state.fields.end.time,
    '02:00',
    'invalid drafts remain available for correction',
  )
  saved.state.update('end', 'time', '18:01')
  assert.equal(toLocalDateTimeString(saved.changes.at(-1)[1]), '2027-01-26T18:01:00')
  saved.state.sync('end', null)
  assert.deepEqual(
    { ...saved.state.fields.end },
    { date: '', time: '' },
    'an external reset clears the controls',
  )
  assert.equal(start.getHours(), 18)
  assert.equal(end.getHours(), 22)
  assert.deepEqual(warnings, [])
  console.log(
    'PASS shared one-time dropdowns, empty/partial dates, future-start and end-after-start limits, overnight dates, invalid-edit recovery, saved timestamps and external resets',
  )
} finally {
  await server.close()
}
