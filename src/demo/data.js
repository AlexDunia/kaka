import { previewDate, previewWeek, previewBestDay, previewPeakTime } from './overviewScenarios.js'
import { eventCountdown, daysUntilEvent } from '../components/event-workspace/overviewModel.js'

const DAY = 86400000
const now = () => new Date().toISOString()
const date = (offset) => new Date(Date.now() + offset * DAY).toISOString()
export const DATA_KEY = 'rushhour:preview:v1:data'
export const STATIC_EVENT_IMAGES = [
  'https://res.cloudinary.com/dnuhjsckk/image/upload/v1745339803/Comedy-Meets-dance_s2egap.jpg',
  'https://res.cloudinary.com/dnuhjsckk/image/upload/v1745339803/6th-Service-with-mudiaga_1_hjvlab.jpg',
  'https://res.cloudinary.com/dnuhjsckk/image/upload/v1745339804/IMG-20250219-WA0008_entmwi.jpg',
  'https://res.cloudinary.com/dnuhjsckk/image/upload/v1749023864/photo_2025-06-03_17-14-37_jxz7np.jpg',
]

// Update saved previews once, preserving artwork the organiser already chose.
export function applyStaticEventArtwork(db) {
  if (db.artwork_version === 1) return db
  db.events.forEach((event, index) => {
    const image = event.form.coverImage
    if (!image || /(?:^|\/)images\/static-event-cover\.svg$/.test(image))
      event.form.coverImage = STATIC_EVENT_IMAGES[index % STATIC_EVENT_IMAGES.length]
  })
  db.artwork_version = 1
  return db
}
export const clone = (value) => JSON.parse(JSON.stringify(value))
export function seedData() {
  const user = {
    id: 700001,
    name: 'Tomi Adeyemi',
    email: 'tomi@example.test',
    role: 'user',
    email_verified_at: now(),
  }
  const events = [
    ['Lagos after hours', 'paid', 'active', 14],
    ['Creative community meetup', 'free', 'active', 21],
    ['Design and ideas workshop', 'paid', 'draft', 35],
    ['Summer sounds Lagos', 'paid', 'active', -30],
  ].map(([title, ticketMode, status, offset], i) => ({
    id: 700001 + i,
    version: 1,
    status,
    lifecycle: 'open',
    form: {
      title,
      ticketMode,
      startsAt: date(offset),
      endsAt: date(offset + 0.2),
      timeZone: 'Africa/Lagos',
      venueTimezone: 'Africa/Lagos',
      eventType: 'one_time',
      format: 'in_person',
      venue: 'The Garden, Victoria Island',
      city: 'Lagos',
      category: 'Music',
      description:
        'An evening of music, good food, and time with your community. Come along with friends and enjoy the experience.',
      organiser: 'Lagos collective',
      organiserWebsite: '',
      tags: 'Music,Community',
      coverImage: STATIC_EVENT_IMAGES[i % STATIC_EVENT_IMAGES.length],
      secondaryImages: [],
      freeCapacity: 200,
      recurrence: null,
      attendeeFields: [
        { id: 'name', label: 'Full name', enabled: true, required: true },
        { id: 'email', label: 'Email address', enabled: true, required: true },
      ],
      extraDetails: [
        {
          type: 'faq',
          label: 'When should I arrive?',
          value: 'Doors open 30 minutes before the event.',
        },
      ],
      publicProfile: {},
      tickets:
        ticketMode === 'free'
          ? []
          : [
              {
                id: 710001 + i * 10,
                name: 'General admission',
                unitType: 'individual',
                color: '#ec4899',
                price: 5000,
                units: 150,
                peoplePerUnit: 1,
                maxPerPerson: 10,
                visible: true,
                perks: 'Entry to the event',
                salesStart: null,
                salesEnd: null,
              },
              {
                id: 710002 + i * 10,
                name: 'VIP',
                unitType: 'individual',
                color: '#8b5cf6',
                price: 15000,
                units: 40,
                peoplePerUnit: 1,
                maxPerPerson: 5,
                visible: true,
                perks: 'Priority entry and reserved seating',
                salesStart: null,
                salesEnd: null,
              },
              {
                id: 710003 + i * 10,
                name: 'Table for four',
                unitType: 'table',
                color: '#f59e0b',
                price: 50000,
                units: 10,
                peoplePerUnit: 4,
                maxPerPerson: 2,
                visible: true,
                perks: 'A shared table for four guests',
                salesStart: null,
                salesEnd: null,
              },
            ],
    },
  }))
  return {
    schema: 1,
    nextId: 720000,
    user,
    events,
    orders: [],
    attendees: [],
    discounts: events.map((e, i) => ({
      id: 730000 + i,
      event_id: e.id,
      code: 'WELCOME10',
      name: 'Community welcome',
      partner: 'Lagos collective',
      type: 'percentage',
      value: 10,
      usage_limit: 100,
      active: true,
      used: 0,
      reserved: 0,
      version: 1,
      starts_at: null,
      ends_at: null,
      ticket_type_ids: null,
    })),
    links: events.flatMap((e, i) =>
      ['direct', 'whatsapp', 'instagram'].map((channel, j) => ({
        id: 740000 + i * 10 + j,
        event_id: e.id,
        source_code: channel,
        channel,
        label:
          channel === 'direct'
            ? 'Your event link'
            : channel === 'whatsapp'
              ? 'WhatsApp'
              : 'Instagram',
        is_system: true,
        promoter_id: null,
        promoter: null,
      })),
    ),
    promoters: [],
    entrances: events.map((e, i) => ({
      id: 750000 + i,
      event_id: e.id,
      name: 'Main entrance',
      active: true,
      can_check_in: true,
      entry_reason: null,
      opens_at: null,
      closes_at: null,
    })),
    movements: [],
    refunds: [],
    staff: [],
    accounts: [],
    notifications: [
      {
        id: 1,
        event_id: events[0].id,
        title: 'Your local preview is ready',
        body: 'Explore your events and try the forms. Changes stay in this browser.',
        read_at: null,
        created_at: now(),
        type: 'event_published',
        destination: { view: 'overview' },
      },
    ],
    requests: {},
    contacts: [],
  }
}
export function publicEvent(db, e) {
  const f = e.form
  const ticketTypes = f.tickets.map((t) => {
    const sold = db.orders
      .filter((o) => ['paid', 'registered', 'partially_refunded'].includes(o.status))
      .flatMap((o) => o.items)
      .filter((l) => l.ticket_type_id === t.id)
      .reduce((n, l) => n + l.quantity - (l.refunded_quantity || 0), 0)
    return {
      ...t,
      unit_type: t.unitType,
      price: Number(t.price),
      quantity: Number(t.units),
      people_per_unit: t.peoplePerUnit,
      max_per_person: t.maxPerPerson,
      description: t.perks,
      sales_start_date: t.salesStart,
      sales_end_date: t.salesEnd,
      configured_capacity_units: Number(t.units),
      effective_capacity_units: Number(t.units),
      sold_units: sold,
      reserved_units: 0,
      available_quantity: Math.max(0, t.units - sold),
      available_units: Math.max(0, t.units - sold),
      admission_capacity: t.units * t.peoplePerUnit,
      price_minor: Math.round(Number(t.price) * 100),
      sold_percent: t.units ? (sold / t.units) * 100 : 0,
    }
  })
  return {
    id: e.id,
    title: f.title,
    description: f.description,
    date: f.startsAt,
    ends_at: f.endsAt,
    event_timezone: f.timeZone,
    event_type: f.eventType,
    event_format: f.format,
    ticket_mode: f.ticketMode,
    status: e.status,
    lifecycle_state: e.lifecycle,
    booking_supported:
      e.status === 'active' && e.lifecycle === 'open' && new Date(f.endsAt) > new Date(),
    price: f.ticketMode === 'free' ? 0 : Math.min(...ticketTypes.map((t) => t.price)),
    total_tickets:
      f.ticketMode === 'free'
        ? f.freeCapacity
        : ticketTypes.reduce((n, t) => n + t.quantity * t.people_per_unit, 0),
    main_image: f.coverImage,
    banner_url: f.secondaryImages[0] || f.coverImage,
    category: { id: 1, name: f.category },
    category_id: 1,
    organizer: { id: db.user.id, name: f.organiser },
    created_by: db.user.id,
    address: {
      venue_name: f.venue,
      address_line1: 'Victoria Island',
      city: f.city,
      state: 'Lagos',
      country: 'Nigeria',
    },
    ticket_types: ticketTypes,
    registration_fields: f.attendeeFields,
    extra_details: f.extraDetails,
    public_profile: f.publicProfile,
    tags: f.tags,
    media: f.secondaryImages.map((url, i) => ({ id: i, url, is_cover: false })),
    faqs: [],
    sub_categories: [],
  }
}
export function eventListItem(e) {
  const timingEvent = {
    status: e.status,
    starts_at: e.form.startsAt,
    ends_at: e.form.endsAt,
    timezone: e.form.timeZone,
  }
  const state = eventCountdown(timingEvent).state
  return {
    id: e.id,
    title: e.form.title,
    status: e.status,
    phase: state === 'unknown' ? 'upcoming' : state,
    ticket_mode: e.form.ticketMode,
    starts_at: e.form.startsAt,
    ends_at: e.form.endsAt,
    timezone: e.form.timeZone,
    venue: e.form.venue,
    cover_image: e.form.coverImage,
    days_to_go: Math.max(0, daysUntilEvent(timingEvent) ?? 0),
    public_path: `/events/${e.id}-local-preview`,
  }
}
export const page = (rows, params = {}) => {
  const per = Math.max(1, Math.min(100, Number(params.per_page) || 30)),
    current = Math.max(1, Number(params.page) || 1)
  const data = rows.slice((current - 1) * per, current * per)
  return {
    data,
    current_page: current,
    last_page: Math.max(1, Math.ceil(rows.length / per)),
    total: rows.length,
    per_page: per,
    from: data.length ? (current - 1) * per + 1 : null,
    to: data.length ? (current - 1) * per + data.length : null,
  }
}
export function metrics(db, eventId, selectedLines) {
  const lines =
    selectedLines || db.orders.flatMap((o) => o.items).filter((l) => l.event_id === eventId)
  const units = lines.reduce((n, l) => n + l.quantity - (l.refunded_quantity || 0), 0)
  const gross = lines.reduce((n, l) => n + l.line_total_minor, 0),
    discounts = lines.reduce((n, l) => n + l.discount_minor, 0),
    refunded = lines.reduce((n, l) => n + l.refunded_minor, 0)
  const guests = db.attendees.filter(
    (g) =>
      g.event_id === eventId && (!selectedLines || lines.some((l) => l.id === g.order_item_id)),
  )
  const money = {
    currency: 'NGN',
    retained_product_units: units,
    gross_minor: gross,
    discounts_minor: discounts,
    refunds_minor: refunded,
    ticket_revenue_minor: gross - discounts - refunded,
    seller_net_minor: gross - discounts - refunded,
    fees_minor: 0,
    charged_minor: gross - discounts,
    platform_fee_minor: 0,
    platform_fee_reversed_minor: 0,
    provider_fee_minor: 0,
    seller_net_before_refunds_minor: gross - discounts,
    pending_settlement_minor: gross - discounts - refunded,
    confirmed_settled_minor: 0,
    seller_recovery_due_minor: 0,
    admissions_covered: guests.length,
    financial_evidence_unknown: false,
    orders: new Set(lines.map((l) => l.order_public_id)).size,
  }
  return {
    sales: units,
    guests: guests.length,
    arrived: guests.filter((g) => g.entries > 0).length,
    product_units: units,
    retained_product_units: units,
    actual_attendance: guests.filter((g) => g.entries > 0).length,
    currently_inside: guests.filter((g) => g.inside).length,
    by_currency: [money],
    admissions_covered: guests.length,
  }
}
export function overview(db, e) {
  const m = metrics(db, e.id),
    money = m.by_currency[0],
    tickets = publicEvent(db, e).ticket_types
  const count = m.retained_product_units,
    capacity =
      e.form.ticketMode === 'free'
        ? e.form.freeCapacity
        : tickets.reduce((n, t) => n + t.quantity, 0)
  const lines = db.orders
    .flatMap((o) => o.items.map((l) => ({ ...l, at: o.paid_at || o.created_at })))
    .filter((l) => l.event_id === e.id)
  const series = Array.from({ length: 30 }, (_, i) => {
    const day = previewDate(Date.now() + (i - 29) * DAY, e.form.timeZone || 'Africa/Lagos'),
      rows = lines.filter((l) => previewDate(l.at, e.form.timeZone || 'Africa/Lagos') === day)
    return {
      date: day,
      units_sold: rows.reduce((n, l) => n + l.quantity - (l.refunded_quantity || 0), 0),
      revenue_minor: rows.reduce(
        (n, l) => n + l.line_total_minor - l.discount_minor - (l.refunded_minor || 0),
        0,
      ),
      orders: rows.length,
    }
  })
  const currentWeek = previewWeek(previewDate(Date.now(), e.form.timeZone || 'Africa/Lagos'))
  const weekSeries = series.filter((day) => day.date >= currentWeek)
  const previousWeek = new Date(Date.parse(`${currentWeek}T12:00:00Z`) - 7 * DAY)
    .toISOString()
    .slice(0, 10)
  const previousLines = lines.filter(
    (line) =>
      previewDate(line.at, e.form.timeZone || 'Africa/Lagos') >= previousWeek &&
      Date.parse(line.at) <= Date.now() - 7 * DAY,
  )
  const sources = db.links
    .filter((l) => l.event_id === e.id)
    .map((l) => ({
      ...l,
      views: l.source_code === 'direct' ? count * 4 : 0,
      unique_visitors: l.source_code === 'direct' ? count * 3 : 0,
      buyers: l.source_code === 'direct' ? count : 0,
      buyer_share_percent: l.source_code === 'direct' && count ? 100 : 0,
      conversion_percent: count ? 100 / 3 : 0,
      units_sold: l.source_code === 'direct' ? count : 0,
      orders: l.source_code === 'direct' ? count : 0,
      converted_visitors: l.source_code === 'direct' ? count : 0,
      seller_net_minor: l.source_code === 'direct' ? money.seller_net_minor : 0,
      revenue_minor: l.source_code === 'direct' ? money.ticket_revenue_minor : 0,
    }))
  return {
    event: { ...eventListItem(e), currency: 'NGN' },
    metrics: m,
    reporting: { discount_summary: [], social_summary: [] },
    operational_priorities: [],
    sales: {
      units_sold: count,
      capacity_units: capacity,
      reserved_units: 0,
      available_units: capacity - count,
      sold_percent: capacity ? (count / capacity) * 100 : 0,
      this_week_units: weekSeries.reduce((n, p) => n + p.units_sold, 0),
      previous_comparable_units: previousLines.reduce(
        (total, line) => total + line.quantity - (line.refunded_quantity || 0),
        0,
      ),
      previous_week_units: series
        .filter((day) => day.date >= previousWeek && day.date < currentWeek)
        .reduce((total, day) => total + day.units_sold, 0),
      week_status: 'in_progress',
      week_growth_percent: null,
      week_growth_state: 'new',
      admission_capacity: publicEvent(db, e).total_tickets,
      admission_entries_covered: m.admissions_covered,
      actual_attendance: m.actual_attendance,
      currently_inside: m.currently_inside,
      tracking_supported: true,
    },
    revenue: {
      currency: 'NGN',
      total_minor: money.ticket_revenue_minor,
      this_week_minor: weekSeries.reduce((n, p) => n + p.revenue_minor, 0),
      previous_comparable_minor: 0,
      week_growth_percent: null,
      week_growth_state: 'new',
    },
    traffic: {
      views: count * 4,
      page_views: count * 4,
      unique_visitors: count * 3,
      converted_visitors: count,
      conversion_percent: count ? 100 / 3 : 0,
      includes_legacy_views: false,
    },
    buyers: {
      unique_buyers: count,
      average_spend_minor: count ? Math.round(money.ticket_revenue_minor / count) : 0,
    },
    ticket_types: tickets.map((t) => ({
      ...t,
      revenue_minor: t.sold_units * t.price_minor,
      seller_net_minor: t.sold_units * t.price_minor,
    })),
    sales_trend: {
      '7d': series.slice(-7),
      '30d': series,
      all: series,
      max_days: 1095,
      truncated: false,
      from: series[0].date,
    },
    best_sales_day: {
      this_week: previewBestDay(weekSeries, e.form.timeZone || 'Africa/Lagos'),
      overall: previewBestDay(series, e.form.timeZone || 'Africa/Lagos'),
    },
    peak_buying_time: previewPeakTime(
      [...new Map(lines.map((line) => [line.order_public_id, line])).values()],
      e.form.timeZone || 'Africa/Lagos',
    ),
    sources,
    setup: { payout_account_added: db.accounts.length > 0, two_factor_enabled: null },
    generated_at: now(),
  }
}
// Period totals, revenue and attribution come from the same local purchase rows.
export function salesWeek(db, event, report, week) {
  const timezone = event.form.timeZone || 'Africa/Lagos'
  const until =
    week === 'all'
      ? null
      : new Date(Date.parse(`${week}T12:00:00Z`) + 7 * DAY).toISOString().slice(0, 10)
  const inPeriod = (date) => week === 'all' || (date >= week && date < until)
  const lines = db.orders.flatMap((order) => {
    const date = previewDate(order.paid_at || order.created_at, timezone)
    if (!inPeriod(date)) return []
    return order.items.filter((line) => line.event_id === event.id)
  })
  const days = report.sales_trend.all.filter((day) => inPeriod(day.date))
  const units = (rows) =>
    rows.reduce((total, row) => total + row.quantity - (row.refunded_quantity || 0), 0)
  const revenue = (rows) =>
    rows.reduce(
      (total, row) => total + row.line_total_minor - row.discount_minor - (row.refunded_minor || 0),
      0,
    )
  return {
    week,
    timezone,
    period: { from: week === 'all' ? days[0]?.date : week, until: days.at(-1)?.date || week },
    units_sold: units(lines),
    revenue_minor: revenue(lines),
    days,
    sources: report.sources.map((source) => {
      const rows = lines.filter((line) => (line.source_code || 'direct') === source.source_code)
      return { ...source, units_sold: units(rows), revenue_minor: revenue(rows) }
    }),
    discounts: db.discounts
      .filter((discount) => discount.event_id === event.id)
      .map((discount) => ({
        ...discount,
        orders: new Set(
          lines
            .filter((line) => line.discount_id === discount.id)
            .map((line) => line.order_public_id),
        ).size,
        remaining_uses:
          discount.usage_limit == null ? null : Math.max(0, discount.usage_limit - discount.used),
      })),
  }
}

export function makeOrder(db, quote, customer, token, attendees = []) {
  const existing = db.orders.find((o) => token && o.checkout_token === token)
  if (existing) return existing
  const id = ++db.nextId,
    publicId = `STATIC${String(id).padStart(20, '0')}`
  const order = {
    public_id: publicId,
    checkout_token: token,
    discount: quote.discount || null,
    status: quote.total_minor ? 'paid' : 'registered',
    currency: 'NGN',
    subtotal_minor: quote.subtotal_minor,
    discount_minor: quote.discount_minor || 0,
    total_minor: quote.total_minor,
    refunded_minor: 0,
    created_at: now(),
    paid_at: quote.total_minor ? now() : null,
    customer_first_name: customer.first_name || 'Demo',
    customer_last_name: customer.last_name || 'Guest',
    customer_email: customer.email || 'guest@example.test',
    items: [],
  }
  order.items = quote.items.map((line) => {
    const lineId = ++db.nextId,
      e = db.events.find((e) => e.id === line.event_id)
    const item = {
      ...line,
      id: lineId,
      order_public_id: publicId,
      discount_id: quote.discount?.id || null,
      source_code: line.source_code || 'direct',
      currency: 'NGN',
      discount_minor: line.discount_minor || 0,
      refunded_minor: 0,
      refunded_quantity: 0,
      registration_schema: e.form.attendeeFields,
      tickets: [],
    }
    for (let n = 0; n < line.quantity; n++) {
      const ticketId = ++db.nextId,
        ticket = {
          public_id: `STATIC${String(ticketId).padStart(20, '0')}`,
          token: `static-preview-ticket-${ticketId}`,
          admit_count: line.people_per_unit,
          status: 'active',
          attendees: [],
        }
      for (let seat = 0; seat < line.people_per_unit; seat++) {
        const entered =
          attendees.find(
            (a) =>
              (!a.ticket_type_id || Number(a.ticket_type_id) === line.ticket_type_id) &&
              Number(a.unit_index || 0) === n &&
              Number(a.seat_index || 0) === seat,
          )?.answers || {}
        const guest = {
          id: ++db.nextId,
          event_id: e.id,
          name:
            entered.name ||
            (n === 0 && seat === 0
              ? `${order.customer_first_name} ${order.customer_last_name}`
              : null),
          email: entered.email || order.customer_email,
          answers: entered,
          seat_index: seat,
          guest_number: seat + 1,
          order_item_id: lineId,
          ticket_id: ticketId,
          ticket: { ...ticket, attendees: undefined },
          entries: 0,
          inside: false,
          lock_version: 1,
          created_at: now(),
          order_item: {
            ...line,
            id: lineId,
            registration_schema: e.form.attendeeFields,
            order: { ...order, items: undefined },
          },
        }
        db.attendees.push(guest)
        ticket.attendees.push({
          id: guest.id,
          name: guest.name,
          email: guest.email,
          seat_index: seat,
          answers: guest.answers,
        })
      }
      item.tickets.push(ticket)
    }
    return item
  })
  db.orders.push(order)
  return order
}
export function populateSamples(db) {
  const names = [
    'Amara Okafor',
    'Tunde Bello',
    'Zainab Yusuf',
    'Chidi Eze',
    'Ada Williams',
    'Femi Johnson',
    'Bisi Afolabi',
    'Nneka Obi',
  ]
  for (const e of db.events.filter((e) => e.status !== 'draft')) {
    names.forEach((name, i) => {
      // Existing preview purchases and guest edits must survive sample updates.
      if (db.orders.some((order) => order.checkout_token === `sample-${e.id}-${i}`)) return
      const t = e.form.tickets[i % 3],
        price = t ? Math.round(t.price * 100) : 0
      const order = makeOrder(
        db,
        {
          subtotal_minor: price,
          total_minor: price,
          items: [
            {
              ticket_type_id: t?.id || e.id + 1000,
              event_id: e.id,
              event_title: e.form.title,
              ticket_name: t?.name || 'Free admission',
              unit_type: t?.unitType || 'individual',
              people_per_unit: t?.peoplePerUnit || 1,
              unit_price_minor: price,
              quantity: 1,
              line_total_minor: price,
            },
          ],
        },
        {
          first_name: name.split(' ')[0],
          last_name: name.split(' ')[1],
          email: `guest${i + 1}@example.test`,
        },
        `sample-${e.id}-${i}`,
      )
      order.created_at = date(-i - 1)
      order.paid_at = price ? order.created_at : null
    })
  }
  db.samples_version = 1
  return db
}
