import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { createSSRApp } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { createMemoryHistory, createRouter } from 'vue-router'
import * as schedule from '../src/utils/explicitSchedule.js'

const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
})
try {
  const rules = await server.ssrLoadModule('/src/utils/repeatEventDates.js')
  assert.deepEqual(rules.repeatEventDates('2027-01-31', 'monthly', '2027-06-30', '2027-12-31'), [
    '2027-03-31',
    '2027-05-31',
  ])
  assert.deepEqual(rules.repeatEventDates('2028-01-29', 'monthly', '2028-03-31', '2028-12-31'), [
    '2028-02-29',
    '2028-03-29',
  ])
  assert.deepEqual(rules.repeatEventDates('2027-01-01', 'weekly', '2027-01-22', '2027-12-31'), [
    '2027-01-08',
    '2027-01-15',
    '2027-01-22',
  ])
  assert.deepEqual(rules.repeatEventDates('2027-01-01', 'weekly', '2028-01-22', '2027-12-31'), [])
  const config = schedule.emptyConfiguration()
  config.days['2027-01-01'] = {
    sessions: [{ startTime: '18:00', endTime: '20:00' }],
    inheritance: 'independent',
    name: 'Friday music',
  }
  rules.extendScheduleRange(config)
  const dates = ['2027-01-08', '2027-01-15']
  const sessions = Object.fromEntries(
    dates.map((date) => [date, schedule.cloneSchedule(config.days['2027-01-01'].sessions)]),
  )
  sessions['2027-01-15'][0] = { startTime: '19:00', endTime: '21:00' }
  assert.equal(rules.repeatBatchError(config, dates, sessions, '2027-12-31'), '')
  rules.addRepeatedDates(config, '2027-01-01', 'weekly', dates, sessions)
  assert.equal(config.days['2027-01-15'].sessions[0].startTime, '19:00')
  assert.equal(config.days['2027-01-08'].name, 'Friday music')
  assert.equal(rules.scheduleGroups(config).length, 1)
  assert.equal(config.endDateExclusive, '2027-01-16')
  assert.ok(
    rules.repeatBatchError(config, dates, sessions, '2027-12-31'),
    'duplicate repeat batches are rejected',
  )
  delete config.days['2027-01-01']
  rules.normalizeScheduleGroups(config)
  assert.equal(config.days['2027-01-15'].repeat.anchor, '2027-01-08')
  delete config.days['2027-01-08']
  rules.normalizeScheduleGroups(config)
  assert.equal(config.days['2027-01-15'].repeat, undefined)
  const before = schedule.cloneSchedule(config)
  const invalid = { '2027-01-22': [{ startTime: '19:00', endTime: '19:00' }] }
  assert.ok(rules.repeatBatchError(config, ['2027-01-22'], invalid, '2027-12-31'))
  assert.deepEqual(config, before, 'invalid previews do not modify the schedule')
  const overnight = schedule.emptyConfiguration()
  overnight.days['2027-01-01'] = {
    sessions: [{ startTime: '22:00', endTime: '02:00' }],
    inheritance: 'independent',
    coverImage: 'https://example.com/friday.png',
  }
  rules.extendScheduleRange(overnight)
  assert.equal(schedule.sessionError(overnight.days['2027-01-01'].sessions), '')
  const collision = { '2027-01-02': [{ startTime: '01:00', endTime: '03:00' }] }
  assert.ok(rules.repeatBatchError(overnight, ['2027-01-02'], collision, '2027-12-31'))
  collision['2027-01-02'][0].startTime = '02:00'
  assert.equal(rules.repeatBatchError(overnight, ['2027-01-02'], collision, '2027-12-31'), '')
  rules.addRepeatedDates(overnight, '2027-01-01', 'weekly', ['2027-01-08', '2027-01-15'], {
    '2027-01-08': overnight.days['2027-01-01'].sessions,
    '2027-01-15': overnight.days['2027-01-01'].sessions,
  })
  assert.equal(overnight.days['2027-01-08'].coverImage, undefined)
  assert.equal(overnight.days['2027-01-08'].coverSource, '2027-01-01')
  rules.removeOccurrenceDate(overnight, '2027-01-01')
  assert.equal(rules.occurrenceCover(overnight, '2027-01-15'), 'https://example.com/friday.png')
  assert.equal(overnight.days['2027-01-15'].coverSource, '2027-01-08')

  const { default: Section } = await server.ssrLoadModule(
    '/src/components/recurring/RecurringEventSection.vue',
  )
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: {} }],
  })
  await router.push('/')
  const warnings = []
  async function renderSection(model, configure = () => {}) {
    let state
    const app = createSSRApp(Section, { modelValue: model, today: '2027-01-01' })
    app.use(router)
    app.config.warnHandler = (message) => warnings.push(message)
    app.mixin({
      created() {
        if (this.$.type.__name === 'RecurringEventSection') {
          state = this.$.setupState
          configure(state)
        }
      },
    })
    return { html: await renderToString(app), state }
  }
  const initial = await renderSection(schedule.createExplicitSchedule())
  let desktop = false
  globalThis.window = { matchMedia: () => ({ matches: desktop }) }
  const mobile = await renderSection(schedule.createExplicitSchedule())
  mobile.state.selectDate('2027-01-26')
  assert.equal(mobile.state.openControl, '', 'mobile date selection closes without advancing')
  mobile.state.setTime(0, 'startTime', '09:00')
  assert.equal(mobile.state.openControl, '', 'mobile start time does not open end time')
  mobile.state.setTime(0, 'endTime', '10:00')
  assert.equal(mobile.state.openControl, '')
  mobile.state.addTime()
  assert.equal(mobile.state.openControl, '', 'mobile additional sessions remain manually opened')
  desktop = true
  mobile.state.selectDate('2027-01-27')
  assert.equal(mobile.state.openControl, 'date-0-startTime')
  mobile.state.setTime(0, 'startTime', '09:00')
  assert.equal(
    mobile.state.openControl,
    'date-0-endTime',
    'desktop advancement resumes after resize',
  )
  delete globalThis.window
  assert.ok(!initial.html.includes('Add event date'))
  assert.ok(
    initial.html.includes('schedule-date-button'),
    'the recurring form begins with its date dropdown',
  )
  assert.ok(initial.html.includes('Customize this occurrence'))
  assert.ok(initial.html.includes('Add another time for the same day'))
  assert.ok(!initial.html.includes('This date uses your original'))
  assert.ok(
    initial.html.indexOf('Customize this occurrence') <
      initial.html.indexOf('Add another time for the same day'),
  )
  assert.equal(initial.state.canAddTime, false)
  initial.state.addTime()
  assert.equal(
    initial.state.draft.sessions.length,
    1,
    'complete the current session before adding another',
  )
  initial.state.setTime(0, 'startTime', '09:00')
  initial.state.setTime(0, 'endTime', '09:00')
  assert.equal(initial.state.draft.sessions[0].endTime, '')
  initial.state.setTime(0, 'endTime', '08:00')
  assert.equal(initial.state.draft.sessions[0].endTime, '')
  initial.state.setTime(0, 'endTime', '10:00')
  assert.equal(initial.state.canAddTime, true)
  initial.state.setTime(0, 'startTime', '10:00')
  assert.equal(
    initial.state.draft.sessions[0].endTime,
    '',
    'changing a start clears its now-invalid end',
  )
  initial.state.setTime(0, 'endTime', '11:00')
  initial.state.addTime()
  assert.equal(initial.state.draft.sessions.length, 2)
  initial.state.setTime(1, 'startTime', '09:00')
  assert.equal(initial.state.draft.sessions[1].startTime, '')
  initial.state.setTime(1, 'startTime', '11:00')
  initial.state.setTime(1, 'endTime', '11:00')
  assert.equal(initial.state.draft.sessions[1].endTime, '')
  initial.state.setTime(1, 'endTime', '12:00')
  assert.equal(initial.state.canAddTime, true)
  initial.state.setTime(0, 'endTime', '11:30')
  assert.equal(
    initial.state.draft.sessions[0].endTime,
    '11:00',
    'an earlier session cannot move over the following start',
  )
  initial.state.close()
  assert.ok(!initial.html.includes('<dialog') && !initial.html.includes('teleport'))
  assert.equal(initial.state.pendingError(), '')
  initial.state.draft.sessions[0].startTime = '12:00'
  assert.ok(initial.state.pendingError().includes('Add this date'))
  initial.state.close()
  assert.equal(initial.state.pendingError(), '')
  assert.equal(
    initial.state.panel,
    'date',
    'removing/cancelling the last date keeps the inline form available',
  )
  const model = schedule.createExplicitSchedule()
  model.configurations.weekly = config
  const { html, state } = await renderSection(model)
  assert.ok(html.includes('Friday music') && html.includes('Repeat'))
  Object.assign(state.draft, {
    date: '2027-01-20',
    sessions: [{ startTime: '12:00', endTime: '13:00' }],
    customize: true,
    name: 'Lunch',
  })
  state.saveDate()
  assert.equal(state.config.days['2027-01-20'].name, 'Lunch')
  const saved = schedule.cloneSchedule(state.schedule)
  Object.assign(state.draft, {
    date: '2027-01-20',
    sessions: [{ startTime: '12:00', endTime: '13:00' }],
  })
  state.saveDate()
  assert.ok(state.message.includes('already have this date'))
  assert.deepEqual(state.schedule, saved)
  state.close()
  state.openRepeat('2027-01-20', 'weekly')
  assert.ok(state.pendingError().includes('repeated dates'))
  state.repeat.until = '2027-03-03'
  state.saveRepeat()
  assert.equal(state.config.days['2027-02-03'].sessions[0].startTime, '12:00')
  assert.equal(state.groups.length, 2)
  const grouped = await renderSection(state.schedule)
  assert.equal(
    (grouped.html.match(/class="schedule-series-child"/g) || []).length,
    6,
    'all repeated dates are visible inline',
  )
  assert.ok(!grouped.html.includes('View dates') && !grouped.html.includes('<dialog'))
  for (const day of Object.values(state.config.days)) {
    for (const slot of day.sessions) {
      assert.ok(
        grouped.html.includes(schedule.formatScheduleSession(slot)),
        'saved cards show their actual session time range',
      )
    }
  }
  const expanding = await renderSection(state.schedule, (state) => {
    state.panel = 'repeat'
    state.sourceDate = '2027-01-15'
    Object.assign(state.repeat, { frequency: 'weekly', until: '2027-01-29', customize: true })
  })
  const repeatPosition = expanding.html.indexOf('schedule-repeat-panel')
  assert.ok(repeatPosition > expanding.html.indexOf('data-schedule-date="2027-01-15"'))
  assert.ok(
    repeatPosition < expanding.html.indexOf('data-schedule-date="2027-01-20"'),
    'repeat controls expand immediately beneath their source',
  )
  assert.ok(expanding.html.includes('Set different times') && !expanding.html.includes('<dialog'))
  const { default: DatePicker } = await server.ssrLoadModule(
    '/src/components/recurring/ScheduleDatePicker.vue',
  )
  let pickerState,
    selected = ''
  const picker = createSSRApp(DatePicker, {
    modelValue: '2027-01-15',
    minimum: '2027-01-01',
    maximum: '2027-02-28',
    label: 'Date',
    open: true,
    'onUpdate:modelValue': (value) => (selected = value),
  })
  picker.config.warnHandler = (message) => warnings.push(message)
  picker.mixin({
    created() {
      if (this.$.type.__name === 'ScheduleDatePicker') pickerState = this.$.setupState
    },
  })
  const calendar = await renderToString(picker)
  assert.ok(calendar.includes('schedule-date-dropdown') && !calendar.includes('<dialog'))
  pickerState.navigate(-1)
  assert.equal(pickerState.month, '2027-01')
  pickerState.navigate(1)
  pickerState.navigate(1)
  assert.equal(pickerState.month, '2027-02')
  pickerState.select('2027-03-01')
  assert.equal(selected, '')
  pickerState.select('2027-02-15')
  assert.equal(selected, '2027-02-15', 'the inline dropdown emits the same canonical date string')
  assert.ok(schedule.sameDaySessionError([{ startTime: '22:00', endTime: '02:00' }]))
  assert.ok(
    schedule.sameDaySessionError([
      { startTime: '10:00', endTime: '11:00' },
      { startTime: '09:00', endTime: '10:00' },
    ]),
  )
  assert.equal(
    schedule.sameDaySessionError([
      { startTime: '09:00', endTime: '10:00' },
      { startTime: '10:00', endTime: '11:00' },
    ]),
    '',
  )
  const { default: TimePicker } = await server.ssrLoadModule(
    '/src/components/recurring/ScheduleTimeDropdown.vue',
  )
  let timeState,
    pickedTime = '',
    focused = -1
  const timePicker = createSSRApp(TimePicker, {
    label: 'End time',
    open: true,
    after: '09:00',
    maximum: '17:00',
    'onUpdate:modelValue': (value) => (pickedTime = value),
  })
  timePicker.mixin({
    created() {
      if (this.$.type.__name === 'ScheduleTimeDropdown') timeState = this.$.setupState
    },
  })
  const timeHtml = await renderToString(timePicker)
  assert.ok(timeHtml.match(/<button([^>]*)>\s*9:00 AM\s*<\/button>/)[1].includes('disabled'))
  assert.ok(!timeHtml.match(/<button([^>]*)>\s*9:15 AM\s*<\/button>/)[1].includes('disabled'))
  assert.ok(!timeHtml.includes('Show every minute') && !timeHtml.includes('Show fewer times'))
  await timeState.select('09:00')
  assert.equal(pickedTime, '', 'disabled choices cannot emit a time')
  timeState.list = {
    children: Object.fromEntries(
      timeState.options.map((_, index) => [index, { focus: () => (focused = index) }]),
    ),
  }
  timeState.keys({ key: 'Home', preventDefault() {} }, 40)
  assert.equal(timeState.options[focused], '09:15', 'keyboard navigation skips disabled choices')
  timeState.keys({ key: 'End', preventDefault() {} }, 40)
  assert.equal(timeState.options[focused], '17:00')
  async function timeOptions(props) {
    let state
    const app = createSSRApp(TimePicker, { label: 'Time', ...props })
    app.mixin({
      created() {
        if (this.$.type.__name === 'ScheduleTimeDropdown') state = this.$.setupState
      },
    })
    await renderToString(app)
    return state
  }
  const savedMinute = await timeOptions({ modelValue: '18:01' })
  assert.ok(savedMinute.options.includes('18:01'))
  assert.equal(
    savedMinute.options.length,
    97,
    'saved minute precision does not expand to every minute',
  )
  const finalMinute = await timeOptions({ after: '23:58', maximum: '23:59' })
  assert.ok(finalMinute.options.includes('23:59') && finalMinute.allowed('23:59'))
  const narrowWindow = await timeOptions({ after: '09:00', maximum: '09:10' })
  assert.ok(narrowWindow.options.includes('09:01') && narrowWindow.allowed('09:01'))
  assert.equal(narrowWindow.allowed('not-a-time'), false)
  const wire = schedule.scheduleWireValue(state.schedule)
  wire.configurations.monthly.days = []
  wire.configurations.monthly.drafts = []
  assert.ok(schedule.validExplicitScheduleShape(schedule.readExplicitSchedule(wire)))
  assert.deepEqual(warnings, [])
  console.log(
    'PASS weekly/monthly previews, skipped months, leap years, custom times, grouping/removal, duplicates, atomic validation, Vue integration and PHP map round trips',
  )
} finally {
  delete globalThis.window
  await server.close()
}
