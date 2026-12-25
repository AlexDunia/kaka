// Read-only Overview fixtures. These never write the preview store or call Laravel.
export const overviewScenarios = [
  { value: 'current', label: 'Current preview event' },
  { value: 'draft', label: 'Draft' },
  { value: 'published', label: 'Published, no purchases' },
  { value: 'selling', label: 'Tickets selling' },
  { value: 'approaching', label: 'Event approaching' },
  { value: 'sold-out', label: 'Sold out' },
  { value: 'tomorrow', label: 'Tomorrow' },
  { value: 'today', label: 'Today, before the start' },
  { value: 'event-day', label: 'Happening now' },
  { value: 'ended', label: 'Ended' },
  { value: 'paused', label: 'Sales paused' },
  { value: 'postponed', label: 'Postponed' },
  { value: 'scheduled', label: 'Sales scheduled' },
  { value: 'closed', label: 'Sales closed' },
  { value: 'cancelled', label: 'Cancelled' },
]
const DAY = 86400000
const sum = (rows, field) => rows.reduce((total, row) => total + row[field], 0)
export function previewDate(value, timezone) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(new Date(value))
}
export function previewWeek(date) {
  const start = new Date(`${date}T12:00:00Z`)
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7))
  return start.toISOString().slice(0, 10)
}
export function previewBestDay(days, timezone) {
  const maximum = Math.max(0, ...days.map((day) => day.units_sold))
  const leaders = days.filter((day) => day.units_sold === maximum)
  if (!maximum) return null
  if (leaders.length > 1) return { units_sold: maximum, label: 'Several days tied', tied: true }
  const day = leaders[0]
  return {
    ...day,
    label: new Intl.DateTimeFormat('en-GB', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      timeZone: timezone,
    }).format(new Date(`${day.date}T12:00:00Z`)),
  }
}
export function previewPeakTime(records, timezone) {
  const counts = new Map()
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    hour: 'numeric',
    hourCycle: 'h23',
  })
  for (const record of records) {
    const hour = Number(formatter.format(new Date(record.at)))
    counts.set(hour, (counts.get(hour) || 0) + 1)
  }
  const maximum = Math.max(0, ...counts.values())
  const hours = [...counts].filter(([, count]) => count === maximum)
  if (!maximum || hours.length !== 1) return null
  const hour = hours[0][0]
  const label = (value) => `${value % 12 || 12} ${value < 12 ? 'AM' : 'PM'}`
  return { label: `${label(hour)} to ${label((hour + 1) % 24)}` }
}
const sourceNames = { direct: 'Your event link', instagram: 'Instagram', whatsapp: 'WhatsApp' }
function sourcesFor(records) {
  const total = records.length
  return Object.entries(sourceNames).map(([source_code, label]) => {
    const rows = records.filter((record) => record.source_code === source_code)
    return {
      source_code,
      label,
      units_sold: rows.length,
      orders: rows.length,
      buyers: rows.length,
      unique_visitors: rows.length * 3,
      buyer_share_percent: total ? (rows.length * 100) / total : 0,
      revenue_minor: sum(rows, 'revenue_minor'),
    }
  })
}

export function createOverviewScenario(base, state, now = Date.now()) {
  if (state === 'current' || !overviewScenarios.some((item) => item.value === state)) return null
  const timezone = base.event.timezone || 'Africa/Lagos'
  const today = previewDate(now, timezone)
  const week = previewWeek(today)
  const free = base.event.ticket_mode === 'free'
  const empty = ['draft', 'published', 'scheduled'].includes(state)
  const ended = state === 'ended'
  const specifications = [
    {
      id: 'preview-general',
      name: 'General admission',
      count: 36,
      capacity: 100,
      people: 1,
      price: 2000000,
    },
    { id: 'preview-vip', name: 'VIP', count: 12, capacity: 50, people: 1, price: 4000000 },
    {
      id: 'preview-table',
      name: 'Table of 10',
      count: 2,
      capacity: 10,
      people: 10,
      price: 20000000,
    },
  ]
  const records = []
  if (!empty)
    for (const tier of specifications) {
      for (let index = 0; index < tier.count; index++) {
        // Each record represents one completed purchase of one ticket product.
        const sequence = records.length
        const at = now - 12 * 60000 - ((sequence % 13) + (ended ? 4 : 0)) * DAY
        const price = free ? 0 : tier.price
        const discount_code = !free && sequence % 5 === 0 ? 'RUSH10' : null
        records.push({
          at,
          date: previewDate(at, timezone),
          ticket_type_id: tier.id,
          admissions: tier.people,
          revenue_minor: price - (discount_code ? price / 10 : 0),
          source_code: ['direct', 'instagram', 'whatsapp'][sequence % 3],
          discount_code,
        })
      }
    }
  const tiers = specifications.map((tier) => {
    const rows = records.filter((record) => record.ticket_type_id === tier.id)
    const capacity = state === 'sold-out' ? rows.length : tier.capacity
    return {
      id: tier.id,
      name: tier.name,
      sold_units: rows.length,
      capacity_units: capacity,
      effective_capacity_units: capacity,
      available_units: capacity - rows.length,
      people_per_unit: tier.people,
      reserved_units: 0,
      revenue_minor: sum(rows, 'revenue_minor'),
      sold_percent: capacity ? (rows.length * 100) / capacity : 0,
    }
  })
  const series = Array.from({ length: 28 }, (_, index) => {
    const date = previewDate(now - (27 - index) * DAY, timezone)
    const rows = records.filter((record) => record.date === date)
    return {
      date,
      units_sold: rows.length,
      revenue_minor: sum(rows, 'revenue_minor'),
      orders: rows.length,
    }
  })
  const weekRows = records.filter((row) => row.date >= week)
  const previousWeek = new Date(Date.parse(`${week}T12:00:00Z`) - 7 * DAY)
    .toISOString()
    .slice(0, 10)
  const comparableRows = records.filter(
    (row) => row.date >= previousWeek && row.at <= now - 7 * DAY,
  )
  const revenue = sum(records, 'revenue_minor')
  const expected = sum(records, 'admissions')
  const capacity = sum(tiers, 'capacity_units')
  const attendance = state === 'event-day' ? 42 : ended ? 61 : 0
  let starts =
    state === 'tomorrow'
      ? now + DAY
      : state === 'today'
        ? now + 60000
        : state === 'event-day'
          ? now - 2 * 3600000
          : now + (ended ? -2 : state === 'approaching' ? 3 : state === 'sold-out' ? 7 : 30) * DAY
  // Keep the selected calendar-day example true around midnight and DST changes.
  if (state === 'tomorrow') {
    const nextDate = new Date(Date.parse(`${today}T12:00:00Z`) + DAY).toISOString().slice(0, 10)
    const candidate = previewDate(starts, timezone)
    if (candidate !== nextDate) starts = now + (candidate > nextDate ? 12 : 36) * 3600000
  }
  if (state === 'today' && previewDate(starts, timezone) !== today)
    starts = now + Math.max(1, (60000 - (now % 60000)) / 2)
  const phase =
    state === 'draft'
      ? 'draft'
      : ended
        ? 'ended'
        : state === 'event-day'
          ? 'live'
          : ['cancelled', 'postponed'].includes(state)
            ? state
            : 'upcoming'
  const money = {
    currency: 'NGN',
    orders: records.length,
    ticket_revenue_minor: revenue,
    seller_net_minor: revenue,
    admissions_covered: expected,
  }
  const overview = {
    ...base,
    event: {
      ...base.event,
      timing: undefined,
      timezone,
      phase,
      status: state === 'draft' ? 'draft' : state === 'cancelled' ? 'cancelled' : 'active',
      starts_at: new Date(starts).toISOString(),
      ends_at: new Date(starts + 8 * 3600000).toISOString(),
      sales_state: ['paused', 'closed', 'scheduled', 'sold-out'].includes(state) ? state : 'open',
      sales_open_at: state === 'scheduled' ? new Date(now + 2 * DAY).toISOString() : null,
    },
    metrics: {
      by_currency: [money],
      actual_attendance: attendance,
      currently_inside: state === 'event-day' ? 38 : 0,
    },
    sales: {
      units_sold: records.length,
      capacity_units: capacity,
      reserved_units: 0,
      available_units: capacity - records.length,
      sold_percent: (records.length * 100) / capacity,
      this_week_units: weekRows.length,
      previous_comparable_units: comparableRows.length,
      admission_entries_covered: expected,
      actual_attendance: attendance,
      tracking_supported: true,
    },
    revenue: {
      currency: 'NGN',
      total_minor: revenue,
      this_week_minor: sum(weekRows, 'revenue_minor'),
    },
    traffic: {
      page_views: empty && state !== 'draft' ? 32 : records.length * 4,
      unique_visitors: empty && state !== 'draft' ? 24 : records.length * 3,
      converted_visitors: records.length,
      conversion_percent: records.length ? 100 / 3 : 0,
    },
    buyers: {
      unique_buyers: records.length,
      average_spend_minor: records.length ? Math.round(revenue / records.length) : 0,
    },
    ticket_types: tiers,
    sales_trend: { '7d': series.slice(-7), '30d': series, all: series },
    best_sales_day: {
      this_week: previewBestDay(
        series.filter((day) => day.date >= week),
        timezone,
      ),
      overall: previewBestDay(series, timezone),
    },
    sources: sourcesFor(records),
    peak_buying_time: previewPeakTime(records, timezone),
    operational_priorities: [],
    reporting: { discount_summary: [], social_summary: [] },
    preview_state: state,
    generated_at: new Date(now).toISOString(),
  }
  return { overview, records }
}

export function overviewScenarioWeek(preview, week) {
  const { overview, records } = preview
  const until =
    week === 'all'
      ? null
      : new Date(Date.parse(`${week}T12:00:00Z`) + 7 * DAY).toISOString().slice(0, 10)
  const rows = records.filter((row) => week === 'all' || (row.date >= week && row.date < until))
  const days = overview.sales_trend.all.filter(
    (day) => week === 'all' || (day.date >= week && day.date < until),
  )
  const discounted = rows.filter((row) => row.discount_code)
  return {
    week,
    timezone: overview.event.timezone,
    period: { from: week === 'all' ? days[0]?.date : week, until: days.at(-1)?.date || week },
    units_sold: rows.length,
    revenue_minor: sum(rows, 'revenue_minor'),
    days,
    sources: sourcesFor(rows),
    discounts: records.some((row) => row.discount_code)
      ? [{ code: 'RUSH10', orders: discounted.length, usage_limit: null }]
      : [],
  }
}
