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
  let desktop = true
  globalThis.window = { matchMedia: () => ({ matches: desktop }) }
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
  assert.equal(empty.state.openControl, 'end-date')
  assert.equal(empty.state.minimumDate('end'), '2027-01-26')
  assert.equal(empty.changes.at(-1)[1], null, 'a date without a time cannot establish duration')
  empty.state.update('end', 'date', '2027-01-27')
  assert.equal(empty.state.openControl, 'start-time')
  empty.state.update('start', 'time', '12:00')
  assert.equal(empty.changes.at(-1)[1], null)
  assert.ok(empty.state.messages.start, 'future-start restriction remains enforced')
  empty.state.update('start', 'time', '18:00')
  assert.equal(toLocalDateTimeString(empty.changes.at(-1)[1]), '2027-01-26T18:00:00')
  assert.equal(empty.state.messages.start, '')
  assert.equal(empty.state.openControl, 'end-time')
  empty.state.sync('start', empty.changes.at(-1)[1])
  assert.equal(empty.state.fields.start.time, '18:00')
  empty.state.update('end', 'time', '22:00')
  assert.equal(empty.state.openControl, '', 'the final selection closes the picker')

  const datesFirst = await render({
    minimumStart: new Date(2027, 0, 26, 12, 30, 30),
    minimumEnd: new Date(2027, 0, 26, 12, 30, 30),
  })
  datesFirst.state.update('start', 'date', '2027-01-26')
  assert.equal(
    datesFirst.state.minimumTime('start'),
    '12:31',
    'minute choices round up to the valid lead time',
  )
  datesFirst.state.update('start', 'date', '2027-01-28')
  assert.equal(
    datesFirst.state.minimumDate('end'),
    '2027-01-28',
    'end date follows the start date before a time exists',
  )
  datesFirst.state.update('end', 'date', '2027-01-27')
  assert.equal(datesFirst.state.fields.end.date, '', 'an earlier end date cannot be selected')
  datesFirst.state.update('end', 'date', '2027-01-28')
  assert.equal(
    datesFirst.state.minimumTime('end'),
    undefined,
    "an earlier day's time limit does not restrict a future end date",
  )
  datesFirst.state.update('start', 'time', '18:00')
  assert.equal(datesFirst.state.minimumTime('end'), '18:01')
  datesFirst.state.update('end', 'time', '18:00')
  assert.equal(datesFirst.changes.at(-1)[1], null, 'equal start and end times remain invalid')
  assert.equal(datesFirst.state.openControl, 'end-time')
  datesFirst.state.update('end', 'time', '18:15')
  assert.equal(
    toLocalDateTimeString(datesFirst.changes.at(-1)[1]),
    '2027-01-28T18:15:00',
    'same-day events are valid with a later end time',
  )
  datesFirst.state.update('start', 'time', '19:00')
  assert.equal(
    datesFirst.state.fields.end.time,
    '',
    'moving the start past the end clears the invalid end time',
  )
  assert.equal(datesFirst.changes.filter(([side]) => side === 'end').at(-1)[1], null)
  datesFirst.state.update('start', 'date', '2027-01-29')
  assert.equal(
    datesFirst.state.fields.end.date,
    '',
    'moving the start past the end clears the invalid end date',
  )

  const midnight = await render()
  midnight.state.update('start', 'date', '2027-01-26')
  midnight.state.update('end', 'date', '2027-01-26')
  midnight.state.update('start', 'time', '23:59')
  assert.equal(midnight.state.minimumDate('end'), '2027-01-27')
  assert.equal(
    midnight.state.openControl,
    'end-date',
    'a midnight boundary returns to the date that needs correction',
  )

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
  desktop = false
  const mobile = await render({ minimumStart: new Date(2027, 0, 26, 12, 30) })
  for (const [side, field, value] of [
    ['start', 'date', '2027-01-26'],
    ['end', 'date', '2027-01-26'],
    ['start', 'time', '18:00'],
    ['end', 'time', '22:00'],
  ]) {
    mobile.state.toggle(`${side}-${field}`)
    mobile.state.update(side, field, value)
    assert.equal(mobile.state.openControl, '', 'mobile selections never open another picker')
  }
  assert.equal(toLocalDateTimeString(mobile.changes.at(-1)[1]), '2027-01-26T22:00:00')
  mobile.state.update('end', 'time', '17:00')
  assert.equal(mobile.state.openControl, '')
  assert.equal(mobile.changes.at(-1)[1], null, 'mobile still rejects invalid end times')
  desktop = true
  mobile.state.update('start', 'date', '2027-01-27')
  assert.equal(mobile.state.openControl, 'end-date', 'desktop advancement resumes after resize')
  assert.deepEqual(warnings, [])
  console.log(
    'PASS sequential pickers, date-first chronology, same-day and overnight events, changed-start recovery, minute boundaries, saved timestamps and external resets',
  )
} finally {
  delete globalThis.window
  await server.close()
}
