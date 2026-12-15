import {
  DATA_KEY,
  clone,
  seedData,
  populateSamples,
  publicEvent,
  eventListItem,
  page,
  metrics,
  overview,
  makeOrder,
} from './data.js'
import { isStaticMode } from './mode.js'

const fail = (status, message) => {
  const error = new Error(message)
  error.response = { status, data: { message } }
  throw error
}
function read() {
  const raw = localStorage.getItem(DATA_KEY)
  if (!raw) return populateSamples(seedData())
  try {
    const db = JSON.parse(raw)
    if (db.schema !== 1 || !Array.isArray(db.events) || !Array.isArray(db.orders)) throw new Error()
    if (!db.samples_version) populateSamples(db)
    return db
  } catch {
    fail(409, 'Your local preview could not be read. Reset the preview to start again.')
  }
}
const save = (db) => {
  try {
    localStorage.setItem(DATA_KEY, JSON.stringify(db))
  } catch {
    fail(507, 'Your browser could not save this preview. Free some storage and try again.')
  }
}
export const resetStaticData = () => {
  localStorage.removeItem(DATA_KEY)
  window.location.assign(`${import.meta.env?.BASE_URL || '/'}dashboard`)
}
export const saveStaticContact = (contact) => {
  const db = read()
  db.contacts.push({ ...contact, created_at: new Date().toISOString() })
  save(db)
}
const findEvent = (db, id) =>
  db.events.find((e) => e.id === Number(id)) ||
  fail(404, 'This event is not in your local preview. Choose one from your dashboard.')
const findRow = (rows, id) =>
  rows.find((row) => String(row.id ?? row.public_id) === String(id)) ||
  fail(404, 'We could not find this preview record.')
const checkVersion = (record, version) => {
  if (Number(version) !== record.version)
    fail(409, 'These details changed. Reload the page before saving again.')
}
const nonempty = (value, message) => {
  if (typeof value !== 'string' || !value.trim()) fail(422, message)
  return value.trim()
}
const filtered = (rows, params) =>
  rows.filter(
    (row) =>
      !params.q || JSON.stringify(row).toLowerCase().includes(String(params.q).toLowerCase()),
  )
const linesFor = (db, eventId) =>
  db.orders.flatMap((order) =>
    order.items
      .filter((line) => line.event_id === eventId)
      .map((line) => ({ ...line, order: { ...order, items: undefined } })),
  )
function editorRecord(db, e) {
  const tickets = publicEvent(db, e).ticket_types
  return {
    id: e.id,
    version: e.version,
    status: e.status,
    lifecycle_state: e.lifecycle,
    booking_cutoff_at: e.booking_cutoff_at || null,
    public_path: eventListItem(e).public_path,
    form: {
      ...e.form,
      version: e.version,
      tickets: e.form.tickets.map((t) => {
        const stock = tickets.find((row) => row.id === t.id)
        return {
          ...t,
          inventory: {
            configured_capacity_units: stock.quantity,
            sold_units: stock.sold_units,
            reserved_units: 0,
            available_units: stock.available_units,
            admission_capacity: stock.admission_capacity,
          },
        }
      }),
    },
  }
}
function quote(db, payload) {
  if (!Array.isArray(payload.items) || !payload.items.length)
    fail(422, 'Choose a ticket to continue.')
  const items = payload.items.map((requested) => {
    const event = db.events.find((e) =>
      e.form.tickets.some((t) => t.id === Number(requested.ticket_type_id)),
    )
    if (!event || !publicEvent(db, event).booking_supported)
      fail(422, 'This ticket is not available.')
    const t = publicEvent(db, event).ticket_types.find(
      (t) => t.id === Number(requested.ticket_type_id),
    )
    const quantity = Number(requested.quantity)
    if (
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > Math.min(t.available_units, t.max_per_person || 10) ||
      !t.visible
    )
      fail(422, 'Choose an available ticket quantity.')
    return {
      ticket_type_id: t.id,
      event_id: event.id,
      event_title: event.form.title,
      ticket_name: t.name,
      unit_type: t.unit_type,
      people_per_unit: t.people_per_unit,
      unit_price_minor: t.price_minor,
      quantity,
      line_total_minor: t.price_minor * quantity,
      discount_minor: 0,
    }
  })
  let offer = null
  if (payload.discount) {
    offer = db.discounts.find(
      (d) =>
        d.event_id === Number(payload.discount.event_id) &&
        d.code === String(payload.discount.code).toUpperCase() &&
        d.active,
    )
    if (
      !offer ||
      offer.used >= offer.usage_limit ||
      (offer.starts_at && Date.parse(offer.starts_at) > Date.now()) ||
      (offer.ends_at && Date.parse(offer.ends_at) < Date.now())
    )
      fail(422, 'This discount code is not available.')
    for (const line of items.filter(
      (l) =>
        l.event_id === offer.event_id &&
        (!offer.ticket_type_ids || offer.ticket_type_ids.includes(l.ticket_type_id)),
    ))
      line.discount_minor = Math.min(
        line.line_total_minor,
        offer.type === 'fixed'
          ? offer.value
          : Math.round((line.line_total_minor * offer.value) / 100),
      )
  }
  const subtotal = items.reduce((n, l) => n + l.line_total_minor, 0),
    discount = items.reduce((n, l) => n + l.discount_minor, 0)
  return {
    currency: 'NGN',
    subtotal_minor: subtotal,
    discount_minor: discount,
    total_minor: subtotal - discount,
    items,
    discount: offer ? { id: offer.id, code: offer.code } : null,
    registration_schemas: Object.fromEntries(
      items.map((l) => [l.event_id, findEvent(db, l.event_id).form.attendeeFields]),
    ),
  }
}
function scopedRows(db, e, params) {
  return filtered(linesFor(db, e.id), params).filter((l) => {
    const offer = db.discounts.find((d) => d.id === l.discount_id)
    const link = db.links.find((d) => d.event_id === e.id && d.source_code === l.source_code)
    const guests = db.attendees.filter((g) => g.order_item_id === l.id)
    const arrived = guests.filter((g) => g.entries > 0).length
    const at = l.order.paid_at || l.order.created_at
    return (
      (!params.ticket_type_id || l.ticket_type_id === Number(params.ticket_type_id)) &&
      (!params.order_public_id || l.order.public_id === params.order_public_id) &&
      (!params.currency || params.currency === l.currency) &&
      (!params.code || offer?.code === params.code) &&
      (!params.discount_id || offer?.id === Number(params.discount_id)) &&
      (!params.channel || link?.channel === params.channel) &&
      (!params.link_id || link?.id === Number(params.link_id)) &&
      (!params.promoter_id ||
        link?.promoter_id === Number(params.promoter_id) ||
        offer?.promoter_id === Number(params.promoter_id)) &&
      (params.source !== 'discount' || Boolean(offer)) &&
      (params.source !== 'social' || l.source_code !== 'direct') &&
      (!params.buyer ||
        `${l.order.customer_first_name} ${l.order.customer_last_name} ${l.order.customer_email}`
          .toLowerCase()
          .includes(String(params.buyer).toLowerCase())) &&
      (!params.from || at.slice(0, 10) >= params.from) &&
      (!params.until || at.slice(0, 10) <= params.until) &&
      (!params.week ||
        (at.slice(0, 10) >= params.week &&
          at.slice(0, 10) <
            new Date(Date.parse(params.week) + 7 * 86400000).toISOString().slice(0, 10))) &&
      (params.arrival !== 'checked' || arrived > 0) &&
      (params.arrival !== 'pending' || arrived < guests.length) &&
      (params.arrival !== 'complete' || arrived === guests.length)
    )
  })
}
export const getStaticPreferences = (key, fallback = {}) =>
  clone(read().preferences?.[key] ?? fallback)
export const saveStaticPreferences = (key, value) => {
  const db = read()
  db.preferences ||= {}
  db.preferences[key] = clone(value)
  save(db)
}
// Every request in static mode terminates here. There is deliberately no network fallback.
export async function staticAdapter(config) {
  if (!isStaticMode()) fail(409, 'The local preview has ended. Reload the page to continue.')
  if (config.signal?.aborted) {
    const error = new Error('Request cancelled')
    error.code = 'ERR_CANCELED'
    throw error
  }
  const db = read(),
    method = (config.method || 'get').toLowerCase(),
    path = config.url.split('?')[0].replace(/^\/api/, '')
  const input =
      typeof config.data === 'string' ? JSON.parse(config.data || '{}') : config.data || {},
    params = config.params || {}
  const wrap = (data) => ({ data })
  let result
  if (path === '/user') {
    if (method === 'put') {
      nonempty(input.name, 'Enter your name.')
      db.user = { ...db.user, ...input, id: db.user.id, role: 'user' }
    }
    result = db.user
  } else if (path === '/logout') result = { message: 'You have left the local preview.' }
  else if (['/login', '/register', '/forgot-password', '/reset-password'].includes(path))
    fail(409, 'Leave the local preview to manage your real account.')
  else if (['/categories', '/subcategories'].includes(path))
    result = wrap([
      { id: 1, name: 'Music', slug: 'music' },
      { id: 2, name: 'Community', slug: 'community' },
      { id: 3, name: 'Workshops', slug: 'workshops' },
    ])
  else if (path === '/dashboard/events') result = page(db.events.map(eventListItem), params)
  else if (path === '/events' || path === '/user/liked-events') {
    let rows = db.events.filter((e) => e.status === 'active').map((e) => publicEvent(db, e))
    if (path.includes('liked')) rows = rows.filter((e) => db.likes?.includes(e.id))
    rows = filtered(rows, params).filter(
      (e) =>
        !params.category || e.category.name.toLowerCase() === String(params.category).toLowerCase(),
    )
    if (params.city)
      rows = rows.filter((e) =>
        e.address.city.toLowerCase().includes(String(params.city).toLowerCase()),
      )
    if (params.sort?.startsWith('price'))
      rows.sort((a, b) => (a.price - b.price) * (params.sort.endsWith('desc') ? -1 : 1))
    else
      rows.sort(
        (a, b) => (new Date(a.date) - new Date(b.date)) * (params.sort?.endsWith('desc') ? -1 : 1),
      )
    const paged = page(rows, params)
    result = { data: paged.data, meta: { ...paged, data: undefined } }
  } else if (path.startsWith('/events/')) {
    const [, , id, action] = path.split('/'),
      e = findEvent(db, id)
    if (!action) result = wrap(publicEvent(db, e))
    else if (action === 'track-view') {
      db.views ||= []
      if (!db.views.some((v) => v.event_id === e.id && v.view_id === input.view_id))
        db.views.push({ ...input, event_id: e.id })
      result = { message: 'Preview visit recorded locally.' }
    } else if (action === 'check-liked') result = { liked: Boolean(db.likes?.includes(e.id)) }
    else if (action === 'toggle-like') {
      db.likes ||= []
      db.likes = db.likes.includes(e.id)
        ? db.likes.filter((id) => id !== e.id)
        : [...db.likes, e.id]
      result = { liked: db.likes.includes(e.id) }
    } else if (action === 'registration')
      result = wrap({
        event_id: e.id,
        booking_supported: publicEvent(db, e).booking_supported,
        fields: e.form.attendeeFields,
        remaining_capacity:
          e.form.freeCapacity - db.attendees.filter((g) => g.event_id === e.id).length,
      })
    else if (action === 'registrations') {
      if (e.form.ticketMode !== 'free' || !publicEvent(db, e).booking_supported)
        fail(422, 'Registration is not available for this event.')
      const quantity = Number(input.quantity || input.attendees?.length || 1)
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10)
        fail(422, 'Choose between 1 and 10 attendees.')
      if (db.attendees.filter((g) => g.event_id === e.id).length + quantity > e.form.freeCapacity)
        fail(422, 'There are not enough places available.')
      const customer = input.customer || input
      nonempty(customer.email, 'Enter your email address.')
      result = wrap(
        makeOrder(
          db,
          {
            subtotal_minor: 0,
            total_minor: 0,
            items: [
              {
                ticket_type_id: e.id + 1000,
                event_id: e.id,
                event_title: e.form.title,
                ticket_name: 'Free admission',
                unit_type: 'individual',
                people_per_unit: 1,
                unit_price_minor: 0,
                quantity,
                line_total_minor: 0,
              },
            ],
          },
          customer,
          input.request_key || input.checkout_token,
          input.attendees,
        ),
      )
    } else fail(501, 'This action is not available in the local preview yet.')
  } else if (path.startsWith('/create-event')) {
    const id = path.split('/')[2]
    let e = id ? findEvent(db, id) : null
    if (method !== 'get') {
      if (e) checkVersion(e, input.version)
      if (path.endsWith('/publish')) {
        nonempty(e.form.title, 'Add an event title.')
        e.status = 'active'
        e.version++
      } else {
        if (!e) {
          e = {
            id: ++db.nextId,
            version: 0,
            status: 'draft',
            lifecycle: 'open',
            form: { ...clone(seedData().events[0].form), tickets: [] },
          }
          db.events.push(e)
        }
        if (input.title !== undefined) nonempty(input.title, 'Add an event title.')
        const changes = { ...input }
        delete changes.version
        if (changes.tickets) {
          const changed = changes.tickets.map((t) => ({
            ...e.form.tickets.find((old) => old.id === t.id),
            ...t,
            id: t.id || ++db.nextId,
          }))
          changes.tickets =
            changes.ticketCollectionMode === 'replace'
              ? changed
              : [
                  ...e.form.tickets.filter((old) => !changed.some((t) => t.id === old.id)),
                  ...changed,
                ]
        }
        e.form = { ...e.form, ...changes }
        e.version++
      }
    }
    result = wrap(editorRecord(db, e))
  } else if (path.startsWith('/dashboard/events/')) {
    const [, , , id, action] = path.split('/'),
      e = findEvent(db, id),
      report = overview(db, e)
    if (action === 'overview') result = wrap(report)
    else if (action === 'sales-week') {
      const days =
        params.week === 'all'
          ? report.sales_trend.all
          : report.sales_trend.all.filter(
              (p) =>
                p.date >= params.week &&
                p.date <
                  new Date(Date.parse(params.week) + 7 * 86400000).toISOString().slice(0, 10),
            )
      result = wrap({
        week: params.week,
        timezone: e.form.timeZone,
        period: { from: days[0]?.date || params.week, until: days.at(-1)?.date || params.week },
        units_sold: days.reduce((n, p) => n + p.units_sold, 0),
        days,
        sources: report.sources,
        discounts: db.discounts
          .filter((d) => d.event_id === e.id)
          .map((d) => ({ ...d, orders: d.used, remaining_uses: d.usage_limit - d.used })),
      })
    } else if (action === 'share-links') {
      const linkId = path.split('/')[5]
      if (method === 'post') {
        nonempty(input.label, 'Name your sharing link.')
        db.links.push({
          ...input,
          id: ++db.nextId,
          event_id: e.id,
          source_code: `local-${db.nextId}`,
          is_system: false,
        })
      }
      if (method === 'put')
        Object.assign(
          findRow(
            db.links.filter((l) => l.event_id === e.id),
            linkId,
          ),
          input,
        )
      const links = overview(db, e).sources.map((l) => ({
        ...l,
        promoter: db.promoters.find((p) => p.id === l.promoter_id) || null,
      }))
      result = wrap(method === 'put' ? findRow(links, linkId) : links)
    } else fail(501, 'This report is not available in the local preview yet.')
  } else if (path.startsWith('/event-operations/'))
    result = operations(db, path, method, input, params)
  else if (path === '/checkout/quote') result = wrap(quote(db, input))
  else if (path === '/checkout/initialize') {
    nonempty(input.customer?.email, 'Enter your email address.')
    const previous = db.orders.find((o) => o.checkout_token === input.checkout_token)
    if (previous) result = wrap({ order: previous, payment: null })
    else {
      const priced = quote(db, input),
        order = makeOrder(db, priced, input.customer, input.checkout_token, input.attendees)
      if (priced.discount) findRow(db.discounts, priced.discount.id).used++
      result = wrap({ order, payment: null })
    }
  } else if (path.startsWith('/checkout/orders/'))
    result = wrap(findRow(db.orders, path.split('/')[3]))
  else if (path === '/buyer/orders')
    result = page(
      db.orders.map((o) => ({
        ...o,
        id: o.public_id,
        event_name: o.items.map((l) => l.event_title).join(', '),
        amount_minor: o.total_minor,
      })),
      params,
    )
  else if (path === '/checkout/recovery/request') {
    db.recoveryRequests ||= []
    db.recoveryRequests.push({ ...input, created_at: new Date().toISOString() })
    result = { message: 'Preview recovery saved locally. No email was sent.' }
  } else if (path === '/checkout/recovery/exchange')
    fail(422, 'Open your preview order from Your tickets.')
  else if (path === '/seller/banks')
    result = page(
      [
        { code: '058', name: 'Guaranty Trust Bank' },
        { code: '044', name: 'Access Bank' },
        { code: '057', name: 'Zenith Bank' },
      ],
      params,
    )
  else if (path === '/seller/payout-accounts') {
    if (method === 'get') result = page(db.accounts, params)
    else {
      if (!/^\d{10}$/.test(input.account_number || ''))
        fail(422, 'Enter a 10-digit account number.')
      const account = {
        id: ++db.nextId,
        bank_code: input.bank_code,
        bank_name: 'Preview bank',
        account_name: 'Tomi Adeyemi',
        account_number_last4: input.account_number.slice(-4),
        status: 'verified',
        created_at: new Date().toISOString(),
      }
      db.accounts.unshift(account)
      result = wrap(account)
    }
  } else if (path.startsWith('/organizer/notifications')) {
    const rows = db.notifications.filter(
      (n) => !params.event_id || n.event_id === Number(params.event_id),
    )
    if (path.endsWith('/unread-count'))
      result = wrap({ unread_count: rows.filter((n) => !n.read_at).length })
    else if (method === 'get') result = { data: rows, next_cursor: null }
    else if (path.endsWith('/read-all')) {
      db.notifications
        .filter((n) => !input.event_id || n.event_id === Number(input.event_id))
        .forEach((n) => {
          n.read_at = new Date().toISOString()
        })
      result = { message: 'Your preview notifications are marked as read.' }
    } else {
      const row = findRow(db.notifications, path.split('/')[3])
      row.read_at = new Date().toISOString()
      result = wrap(row)
    }
  } else if (path === '/event-staff/invitations/accept')
    fail(422, 'Use your preview dashboard to manage local event access.')
  else fail(501, 'This action is not available in the local preview yet. No request was sent.')
  save(db)
  return {
    data: result instanceof Blob ? result : clone(result),
    status: 200,
    statusText: 'OK',
    headers: {},
    config,
    request: { static: true },
  }
}
function operations(db, path, method, input, params) {
  const [, , eventId, action, id, subaction] = path.split('/'),
    e = findEvent(db, eventId),
    wrap = (data) => ({ data })
  const guests = db.attendees.filter((g) => g.event_id === e.id)
  const lines = scopedRows(db, e, params)
  if (action === 'attendees') {
    if (id === 'export')
      return new Blob(
        [
          'Name,Email\n' +
            filtered(guests, params)
              .filter((g) => lines.some((l) => l.id === g.order_item_id))
              .map((g) =>
                [g.name, g.email].map((v) => `"${String(v).replaceAll('"', '""')}"`).join(','),
              )
              .join('\n'),
        ],
        { type: 'text/csv' },
      )
    if (method === 'get')
      return page(
        filtered(guests, params)
          .filter((g) => lines.some((l) => l.id === g.order_item_id))
          .filter(
            (g) =>
              !params.ticket_type_id ||
              g.order_item.ticket_type_id === Number(params.ticket_type_id),
          ),
        params,
      )
    const guest = findRow(guests, id)
    if (input.version !== undefined && Number(input.version) !== guest.lock_version)
      fail(409, 'This attendee changed. Reload before saving again.')
    const answers = input.answers || input
    nonempty(answers.name || guest.name, 'Enter the attendee name.')
    Object.assign(guest, {
      name: answers.name || guest.name,
      email: answers.email || guest.email,
      answers: { ...guest.answers, ...answers },
    })
    guest.lock_version++
    return wrap(guest)
  }
  if (action === 'purchases') {
    if (id) {
      const order = findRow(
          db.orders.filter((o) => o.items.some((l) => l.event_id === e.id)),
          id,
        ),
        items = order.items.filter((l) => l.event_id === e.id),
        attendees = guests.filter((g) => g.order_item.order.public_id === id)
      return wrap({
        order,
        items: page(
          items.map((item) => ({
            ...item,
            amount_paid_minor: Math.max(
              0,
              item.line_total_minor - item.discount_minor - item.refunded_minor,
            ),
          })),
          params,
        ),
        attendees: page(attendees, params),
        totals: {
          ...order,
          amount_paid_minor: order.total_minor,
          quantity: items.reduce((n, l) => n + l.quantity, 0),
          people: attendees.length,
          expected_guests: attendees.length,
          products: items.map(({ unit_type, people_per_unit, quantity }) => ({
            unit_type,
            people_per_unit,
            quantity,
          })),
          complimentary: order.total_minor === 0,
        },
        discount: null,
      })
    }
    if (Number(params.group_orders)) {
      const orders = db.orders
        .filter((o) => lines.some((l) => l.order.public_id === o.public_id))
        .map((o) => {
          const items = o.items.filter((l) => l.event_id === e.id)
          return {
            summary: true,
            order: { ...o, items: undefined },
            total_minor: o.total_minor,
            amount_paid_minor: o.total_minor,
            refunded_minor: o.refunded_minor,
            currency: o.currency,
            quantity: items.reduce((n, l) => n + l.quantity, 0),
            people: items.reduce((n, l) => n + l.quantity * l.people_per_unit, 0),
            products: items.map(({ ticket_name, unit_type, people_per_unit, quantity }) => ({
              ticket_name,
              unit_type,
              people_per_unit,
              quantity,
            })),
            ticket_names: items.map((l) => l.ticket_name),
            arrived_guests: 0,
            guest_places: guests.filter((g) => g.order_item.order.public_id === o.public_id).length,
          }
        })
      return { ...page(orders, params), summary: metrics(db, e.id, lines) }
    }
    return { ...page(lines, params), summary: metrics(db, e.id, lines) }
  }
  if (action === 'purchase-sources')
    return page(
      params.kind === 'social'
        ? db.links.filter((l) => l.event_id === e.id)
        : db.discounts
            .filter((d) => d.event_id === e.id)
            .map((d) => ({ ...d, status: d.active ? 'available' : 'paused' })),
      params,
    )
  if (action === 'earnings') return wrap(metrics(db, e.id, lines))
  if (action === 'discounts') {
    const rows = db.discounts.filter((d) => d.event_id === e.id)
    if (method === 'get')
      return {
        ...page(
          rows.filter((d) => !params.code || d.code === params.code),
          params,
        ),
        summary: {
          total: rows.length,
          active: rows.filter((d) => d.active).length,
          used: rows.reduce((n, d) => n + d.used, 0),
        },
      }
    nonempty(input.code, 'Enter a discount code.')
    nonempty(input.name, 'Name your discount.')
    if (!(Number(input.value) > 0) || (input.type === 'percentage' && input.value > 100))
      fail(422, 'Enter a valid discount amount.')
    if (rows.some((d) => d.code === input.code && String(d.id) !== String(id)))
      fail(422, 'Choose a different discount code.')
    const record = id
      ? findRow(rows, id)
      : { id: ++db.nextId, event_id: e.id, used: 0, reserved: 0, version: 0 }
    if (id) checkVersion(record, input.version)
    Object.assign(record, input, { version: record.version + 1 })
    if (!id) db.discounts.push(record)
    return wrap(record)
  }
  if (action === 'promoters') {
    const rows = db.promoters.filter((p) => p.event_id === e.id)
    if (subaction === 'report')
      return wrap({
        promoter: findRow(rows, id),
        link: { by_currency: [] },
        discount: { by_currency: [] },
        combined: {
          period: { lifetime: true, timezone: e.form.timeZone },
          metrics: metrics(db, e.id),
          ...metrics(db, e.id),
        },
        links: page([], params),
        codes: page([], params),
        discounts: page([], params),
      })
    if (method === 'get') return page(rows, params)
    nonempty(input.name, 'Enter a promoter name.')
    const row = id ? findRow(rows, id) : { id: ++db.nextId, event_id: e.id }
    Object.assign(row, { name: input.name })
    if (!id) db.promoters.push(row)
    return wrap(row)
  }
  if (action === 'admission') {
    if (!id)
      return wrap({
        event: { ...publicEvent(db, e), allow_reentry: Boolean(e.allow_reentry) },
        role: 'owner',
        entrances: db.entrances.filter((x) => x.event_id === e.id),
        summary: {
          has_entries: guests.some((g) => g.entries),
          latest_entry: null,
          totals: {
            guests: guests.length,
            checked_in: guests.filter((g) => g.entries).length,
            inside_now: guests.filter((g) => g.inside).length,
            not_arrived: guests.filter((g) => !g.entries).length,
          },
        },
      })
    if (id === 'history')
      return page(
        db.movements.filter((m) => m.event_id === e.id),
        params,
      )
    if (id === 'settings') {
      e.allow_reentry = Boolean(input.allow_reentry)
      return wrap({ allow_reentry: e.allow_reentry })
    }
    const ticketGuests = guests.filter(
      (g) => g.ticket.token === input.token && g.ticket.status !== 'revoked',
    )
    if (!ticketGuests.length) fail(422, 'This ticket is not in your local preview.')
    const entrance = db.entrances.find(
      (x) => x.event_id === e.id && x.id === Number(input.entrance_id) && x.active,
    )
    if (!entrance) fail(422, 'Choose an active entrance.')
    const summary = () => ({
      ticket_public_id: ticketGuests[0].ticket.public_id,
      ticket_status: 'active',
      ticket_name: ticketGuests[0].order_item.ticket_name,
      admit_count: ticketGuests.length,
      inside_count: ticketGuests.filter((g) => g.inside).length,
      remaining_first_entries: ticketGuests.filter((g) => !g.entries).length,
    })
    if (id === 'lookup') return wrap(summary())
    if (id === 'movements') {
      const key = `admission:${e.id}:${input.request_key}`
      if (db.requests[key]) return wrap(db.requests[key])
      const available = ticketGuests.filter((g) =>
        input.direction === 'out' ? g.inside : !g.inside && (!g.entries || e.allow_reentry),
      )
      if (!Number.isInteger(input.count) || input.count < 1 || input.count > available.length)
        fail(422, 'That count is not available for this ticket.')
      for (const guest of available.slice(0, input.count)) {
        guest.inside = input.direction === 'in'
        if (guest.inside) guest.entries++
        guest.lock_version++
      }
      db.movements.unshift({
        id: ++db.nextId,
        event_id: e.id,
        ticket_public_id: ticketGuests[0].ticket.public_id,
        entrance_id: entrance.id,
        entrance_name: entrance.name,
        direction: input.direction,
        count: input.count,
        occurred_at: new Date().toISOString(),
      })
      const result = {
        ...summary(),
        outcome: 'recorded',
        direction: input.direction,
        count: input.count,
      }
      db.requests[key] = result
      return wrap(result)
    }
  }
  if (action === 'entrances') {
    nonempty(input.name, 'Name your entrance.')
    const row = id
      ? findRow(
          db.entrances.filter((x) => x.event_id === e.id),
          id,
        )
      : { id: ++db.nextId, event_id: e.id, active: true }
    Object.assign(row, input, { can_check_in: input.active !== false, entry_reason: null })
    if (!id) db.entrances.push(row)
    return wrap(row)
  }
  if (action === 'tickets' && subaction === 'resend') {
    db.deliveries ||= []
    db.deliveries.push({ event_id: e.id, ticket_id: id, created_at: new Date().toISOString() })
    return { message: 'Preview resend saved locally. No email was sent.' }
  }
  if (action === 'lifecycle') {
    checkVersion(e, input.version)
    const states = {
      close_sales: 'sales_closed',
      reopen_sales: 'open',
      cancel: 'cancelled',
      complete: 'completed',
      archive: 'archived',
    }
    if (input.action === 'set_cutoff') e.booking_cutoff_at = input.booking_cutoff_at
    e.lifecycle = states[input.action] || input.lifecycle_state || e.lifecycle
    e.version++
    return wrap({ id: e.id, version: e.version, lifecycle_state: e.lifecycle })
  }
  if (action === 'refunds') {
    if (method === 'get')
      return page(
        db.refunds.filter((r) => r.event_id === e.id),
        params,
      )
    return wrap(
      findRow(
        db.refunds.filter((r) => r.event_id === e.id),
        id,
      ),
    )
  }
  if (action === 'orders' && subaction === 'refunds') {
    const key = `refund:${e.id}:${input.request_key}`
    if (db.requests[key]) return wrap(db.requests[key])
    const order = findRow(db.orders, id)
    nonempty(input.reason, 'Add a refund reason.')
    const items = order.items.filter(
      (l) => l.event_id === e.id && input.order_item_ids?.includes(l.id) && !l.refunded_minor,
    )
    if (!items.length) fail(422, 'Choose a purchase that can be refunded.')
    let amount = 0
    for (const item of items) {
      item.refunded_minor = item.line_total_minor - item.discount_minor
      item.refunded_quantity = item.quantity
      for (const guest of db.attendees.filter((g) => g.order_item_id === item.id))
        guest.ticket.status = 'revoked'
      amount += item.refunded_minor
    }
    order.refunded_minor += amount
    order.status = order.refunded_minor === order.total_minor ? 'refunded' : 'partially_refunded'
    const refund = {
      public_id: `STATICREFUND${++db.nextId}`,
      event_id: e.id,
      order_id: order.public_id,
      amount_minor: amount,
      currency: order.currency,
      status: 'processed',
      reason: input.reason,
      created_at: new Date().toISOString(),
      processed_at: new Date().toISOString(),
    }
    db.refunds.push(refund)
    db.requests[key] = refund
    return wrap(refund)
  }
  if (action === 'staff') {
    if (method === 'get')
      return {
        ...page([], params),
        meta: { current_page: 1, last_page: 1, total: 0 },
        invitations: db.staff.filter((s) => s.event_id === e.id && !s.revoked_at),
      }
    if (method === 'delete') {
      db.staff = db.staff.filter(
        (s) => s.event_id !== e.id || String(s.id) !== String(subaction || id),
      )
      return { message: 'Preview access removed.' }
    }
    nonempty(input.email, 'Enter an email address.')
    const row = {
      ...input,
      id: ++db.nextId,
      event_id: e.id,
      status: 'pending',
      expires_at: new Date(Date.now() + 7 * 86400000).toISOString(),
      accepted_at: null,
      revoked_at: null,
      sent_at: null,
      name: input.email,
      created_at: new Date().toISOString(),
    }
    db.staff.push(row)
    return wrap(row)
  }
  fail(501, 'This action is not available in the local preview yet. No request was sent.')
}
