import { isStaticMode } from '@/demo/mode'
import { getStaticPreferences, saveStaticPreferences } from '@/demo/adapter'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { getActivePinia } from 'pinia'
import { v4 as uuid, v5 as fingerprintUuid } from 'uuid'
import { useAuthStore } from '@/stores/auth'
import * as api from '@/services/eventOperationsService'
const caches = new WeakMap()
const pageState = () => ref({ current_page: 1, last_page: 1, total: 0, per_page: 30 })
export function useLiveWorkspaceAttendees(eventId, actualMode) {
  const auth = useAuthStore()
  const account = auth.user?.id
  const pinia = getActivePinia()
  if (!caches.has(pinia)) caches.set(pinia, new Map())
  const cache = caches.get(pinia),
    key = `${account}:${eventId}`
  if (!cache.has(key)) cache.set(key, createModel(eventId, actualMode, account))
  const model = cache.get(key)
  onMounted(model.attach)
  onBeforeUnmount(() => {
    if (model.detach()) cache.delete(key)
  })
  watch(
    () => auth.user?.id,
    (value) => {
      if (value !== account) model.clear()
    },
  )
  return model
}
function createModel(eventId, actualMode, account) {
  const pendingKey = `rushhour-admission-request:${account}:${eventId}`
  const guests = ref([]),
    orders = ref([]),
    movements = ref([]),
    entrances = ref([])
  const mode = ref(actualMode === 'free' ? 'free' : 'paid')
  const previewPreferences = isStaticMode()
    ? getStaticPreferences(`attendees:${eventId}`, { photos: {}, alerts: {} })
    : { photos: {}, alerts: {} }
  const photos = ref(previewPreferences.photos),
    activity = ref({}),
    alerts = ref(previewPreferences.alerts)
  const context = ref(null),
    loading = ref(false),
    error = ref(''),
    busy = ref(false)
  const attendeesLoading = ref(false),
    purchasesLoading = ref(false),
    historyLoading = ref(false)
  const attendeePage = pageState(),
    purchasePage = pageState(),
    historyPage = pageState()
  const queries = { attendees: { page: 1 }, purchases: { page: 1 }, history: { page: 1 } }
  const salesSummary = ref(null)
  const purchaseDetail = ref(null),
    purchaseGuests = ref([]),
    purchaseDetailLoading = ref(false)
  const purchaseGuestPage = pageState(),
    purchaseItemPage = pageState()
  let detailVersion = 0,
    detailQuery = null
  const versions = { attendees: 0, purchases: 0, history: 0, context: 0 }
  let consumers = 0,
    timer,
    channel,
    active = true,
    refreshing = null,
    pending = null,
    initialLoadFinished = false
  const normalizeGuest = (row) => ({
    ...row,
    id: String(row.id),
    attendeeId: row.id,
    ticketPublicId: row.ticket?.public_id,
    type: row.order_item?.ticket_name || 'Admission',
    name: row.name || (row.guest_number ? `Guest ${row.guest_number}` : 'Guest'),
    originalName: row.name,
    email: row.email || '',
    purchased: row.created_at,
    version: row.lock_version,
    schema: row.order_item?.registration_schema || [],
    orderItemId: row.order_item_id,
    orderPublicId: row.order_item?.order?.public_id,
  })
  function normalizeOrders(rows, guestRows = guests.value) {
    const grouped = new Map()
    for (const row of rows) {
      const order = row.order
      if (!order) continue
      if (row.summary) {
        const pageGuests = guestRows.filter((guest) => guest.orderPublicId === order.public_id)
        grouped.set(order.public_id, {
          id: order.public_id,
          buyer: [order.customer_first_name, order.customer_last_name].filter(Boolean).join(' '),
          email: order.customer_email,
          purchased: order.paid_at || (order.status === 'registered' ? order.created_at : null),
          payment: order.status,
          discount: row.attribution?.discount || null,
          social: row.attribution?.social || null,
          socialSources: row.attribution?.social ? [row.attribution.social] : [],
          ticketIds: pageGuests.map((guest) => guest.id),
          itemIds: [...new Set(pageGuests.map((guest) => guest.orderItemId))],
          amountMinor: row.total_minor,
          amountPaidMinor: row.amount_paid_minor,
          refundedMinor: row.refunded_minor,
          products: row.products,
          ticketNames: row.ticket_names,
          arrivedGuests: row.arrived_guests,
          guestPlaces: row.guest_places,
          currency: row.currency,
          quantity: Number(row.quantity),
          people: Number(row.people),
          lines: [],
          partial: false,
        })
        continue
      }
      if (!grouped.has(order.public_id))
        grouped.set(order.public_id, {
          id: order.public_id,
          buyer: [order.customer_first_name, order.customer_last_name].filter(Boolean).join(' '),
          email: order.customer_email,
          purchased: order.paid_at || (order.status === 'registered' ? order.created_at : null),
          payment: order.status,
          discount: row.attribution?.discount || null,
          social: row.attribution?.social || null,
          socialSources: [],
          ticketIds: [],
          itemIds: [],
          amountMinor: 0,
          currency: row.currency,
          quantity: 0,
          people: 0,
          lines: [],
          partial: true,
        })
      const value = grouped.get(order.public_id)
      if (
        row.attribution?.social &&
        !value.socialSources.some((source) => source.code === row.attribution.social.code)
      )
        value.socialSources.push(row.attribution.social)
      value.itemIds.push(row.id)
      value.lines.push(row)
      value.amountMinor += Number(row.line_total_minor) - Number(row.discount_minor || 0)
      value.quantity += row.quantity
      value.people += row.quantity * row.people_per_unit
      value.ticketIds.push(...guestRows.filter((g) => g.orderItemId === row.id).map((g) => g.id))
    }
    return [...grouped.values()]
  }
  function setListFilters(filters = {}) {
    queries.attendees = { ...filters, page: 1, per_page: 30 }
    queries.purchases = { ...filters, group_orders: 1, page: 1, per_page: 30 }
    guests.value = []
    orders.value = []
    salesSummary.value = null
    if (consumers > 0) return Promise.all([loadAttendees(), loadPurchases()])
  }
  async function loadPurchase(publicId, params = {}, { background = false } = {}) {
    const version = ++detailVersion
    detailQuery = { publicId, params }
    if (purchaseDetail.value?.id !== publicId) {
      purchaseDetail.value = null
      purchaseGuests.value = []
    }
    if (!background) purchaseDetailLoading.value = true
    error.value = ''
    try {
      const data = await api.getPurchase(eventId, publicId, params)
      if (!active || version !== detailVersion) return
      purchaseGuests.value = data.attendees.data.map(normalizeGuest)
      const rows = data.items.data.map((row) => ({ ...row, order: data.order }))
      const normalized = normalizeOrders(rows, purchaseGuests.value)[0]
      purchaseDetail.value = {
        ...normalized,
        id: data.order.public_id,
        buyer: [data.order.customer_first_name, data.order.customer_last_name]
          .filter(Boolean)
          .join(' '),
        email: data.order.customer_email,
        purchased:
          data.order.paid_at || (data.order.status === 'registered' ? data.order.created_at : null),
        buyerFirstName: data.order.customer_first_name,
        amountPaidMinor: data.totals.amount_paid_minor,
        expectedGuests: data.totals.expected_guests,
        complimentary: data.totals.complimentary,
        products: data.totals.products,
        payment: data.order.status,
        currency: Object.hasOwn(data.totals, 'currency')
          ? data.totals.currency
          : data.order.currency,
        lines: rows,
        itemIds: rows.map((row) => row.id),
        amountMinor: data.totals.total_minor,
        grossMinor: data.totals.subtotal_minor,
        discountMinor: data.totals.discount_minor,
        refundedMinor: data.totals.refunded_minor,
        quantity: data.totals.quantity,
        people: data.totals.people,
        discount: data.discount,
        partial: data.items.last_page > 1,
      }
      purchaseGuestPage.value = data.attendees
      purchaseItemPage.value = data.items
    } catch (err) {
      if (version === detailVersion)
        fail(
          err,
          err?.response?.status === 404
            ? mode.value === 'free'
              ? 'We couldn’t find this registration.'
              : 'We couldn’t find this purchase.'
            : mode.value === 'free'
              ? 'We couldn’t load this registration. Please try again.'
              : 'We couldn’t load this purchase. Please try again.',
        )
    } finally {
      if (version === detailVersion) purchaseDetailLoading.value = false
    }
  }
  function leavePurchase() {
    detailQuery = null
    detailVersion++
    purchaseDetailLoading.value = false
    purchaseDetail.value = null
    purchaseGuests.value = []
  }
  const fail = (err, fallback = 'We couldn’t load your event details. Please try again.') => {
    if (!active) return
    error.value = api.operationsError(err, fallback)
    if ([401, 403].includes(err?.response?.status)) {
      clear()
      error.value = api.operationsError(err)
    }
  }
  async function loadAttendees(params = queries.attendees, { background = false } = {}) {
    queries.attendees = { ...queries.attendees, ...params, per_page: 30 }
    const version = ++versions.attendees
    if (!background) attendeesLoading.value = true
    try {
      const result = await api.getAttendees(eventId, queries.attendees)
      if (!active || version !== versions.attendees) return
      guests.value = result.data.map(normalizeGuest)
      attendeePage.value = result
      for (const order of orders.value)
        order.ticketIds = guests.value
          .filter((g) => g.orderPublicId === order.id || order.itemIds.includes(g.orderItemId))
          .map((g) => g.id)
    } catch (err) {
      if (version === versions.attendees)
        fail(err, 'We couldn’t load your guest list. Please try again.')
    } finally {
      if (version === versions.attendees) attendeesLoading.value = false
    }
  }
  async function loadPurchases(params = queries.purchases, { background = false } = {}) {
    queries.purchases = { ...queries.purchases, ...params, group_orders: 1, per_page: 30 }
    const version = ++versions.purchases
    if (!background) purchasesLoading.value = true
    try {
      const result = await api.getPurchases(eventId, queries.purchases)
      if (!active || version !== versions.purchases) return
      orders.value = normalizeOrders(result.data)
      purchasePage.value = result
      salesSummary.value = result.summary ?? null
    } catch (err) {
      if (version === versions.purchases) {
        salesSummary.value = null
        fail(
          err,
          mode.value === 'free'
            ? 'We couldn’t load your registrations. Please try again.'
            : 'We couldn’t load your purchases. Please try again.',
        )
      }
    } finally {
      if (version === versions.purchases) purchasesLoading.value = false
    }
  }
  async function loadHistory(params = queries.history, { background = false } = {}) {
    queries.history = { ...params, per_page: 30 }
    const version = ++versions.history
    if (!background) historyLoading.value = true
    try {
      const result = await api.getAdmissionHistory(eventId, queries.history)
      if (!active || version !== versions.history) return
      movements.value = result.data
        .map((row) => ({
          ...row,
          id: row.ticket_public_id,
          kind: row.direction,
          at: /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(row.occurred_at)
            ? row.occurred_at.replace(' ', 'T') + 'Z'
            : row.occurred_at,
          entrance: row.entrance_name,
        }))
        .reverse()
      historyPage.value = result
    } catch (err) {
      if (version === versions.history)
        fail(err, 'We couldn’t load this ticket’s check-in history. Please try again.')
    } finally {
      if (version === versions.history) historyLoading.value = false
    }
  }
  async function loadContext() {
    const version = ++versions.context
    try {
      const result = await api.getAdmissionContext(eventId)
      if (!active || version !== versions.context) return
      context.value = result
      entrances.value = result.entrances.map((door) => ({ ...door, contacts: [], aliases: [] }))
    } catch (err) {
      if (version === versions.context) fail(err)
    }
  }
  async function refresh({ background = false } = {}) {
    if (!active || refreshing) return refreshing
    loading.value = !background || !initialLoadFinished
    error.value = ''
    refreshing = (async () => {
      await loadContext()
      if (!active || !context.value) return
      await Promise.all([
        loadHistory(queries.history, { background }),
        ...(context.value.role === 'door'
          ? []
          : detailQuery
            ? [loadPurchase(detailQuery.publicId, detailQuery.params, { background })]
            : [
                loadAttendees(queries.attendees, { background }),
                loadPurchases(queries.purchases, { background }),
              ]),
      ])
    })().finally(() => {
      refreshing = null
      initialLoadFinished = true
      loading.value = false
    })
    return refreshing
  }
  const visibleRefresh = () => {
    if (document.visibilityState !== 'hidden') void refresh({ background: true })
  }
  function attach() {
    consumers++
    if (consumers !== 1) return
    void refresh()
    timer = setInterval(visibleRefresh, 5000)
    window.addEventListener('focus', visibleRefresh)
    document.addEventListener('visibilitychange', visibleRefresh)
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(`rushhour-admission:${eventId}`)
      channel.onmessage = visibleRefresh
    }
  }
  function stop() {
    clearInterval(timer)
    channel?.close()
    channel = null
    window.removeEventListener('focus', visibleRefresh)
    document.removeEventListener('visibilitychange', visibleRefresh)
  }
  function clear() {
    active = false
    stop()
    pending = null
    guests.value = []
    orders.value = []
    movements.value = []
    entrances.value = []
    context.value = null
    salesSummary.value = null
    purchaseDetail.value = null
    purchaseGuests.value = []
    leavePurchase()
    attendeesLoading.value = purchasesLoading.value = historyLoading.value = false
    error.value = 'Reopen this event to see its details for your current account.'
  }
  function detach() {
    consumers--
    if (consumers > 0) return false
    clear()
    return true
  }
  const guest = (id) =>
    purchaseGuests.value.find((g) => g.id === String(id)) ||
    guests.value.find((g) => g.id === String(id))
  const visits = (id) => {
    const publicId = guest(id)?.ticketPublicId || id
    return movements.value.filter((v) => v.id === publicId)
  }
  const inside = (id) => Boolean(guest(id)?.inside)
  const everArrived = (id) => Number(guest(id)?.entries) > 0
  const guestState = (id) =>
    inside(id) ? 'Checked in' : everArrived(id) ? 'Checked out' : 'Not arrived'
  const ticketsFor = (order) =>
    order
      ? order.id === purchaseDetail.value?.id
        ? purchaseGuests.value
        : guests.value.filter((g) => order.itemIds.includes(g.orderItemId))
      : []
  const orderFor = (id) =>
    purchaseGuests.value.some((g) => g.id === String(id))
      ? purchaseDetail.value
      : orders.value.find((order) => order.itemIds.includes(guest(id)?.orderItemId))
  async function updateGuest(id, change) {
    if (busy.value) return { ok: false, message: 'Please wait for the current update.' }
    const current = guest(id)
    if (!current)
      return { ok: false, message: 'We couldn’t find this guest. Reload the page and try again.' }
    busy.value = true
    try {
      const answers = current.schema.length
        ? Object.fromEntries(
            current.schema
              .filter(
                (field) =>
                  change[field.id] !== undefined || change.answers?.[field.id] !== undefined,
              )
              .map((field) => [
                field.id,
                ['name', 'email'].includes(field.id) ? change[field.id] : change.answers[field.id],
              ]),
          )
        : { name: change.name, email: change.email }
      const result = await api.updateAttendee(eventId, current.attendeeId, {
        version: current.version,
        answers,
      })
      if (active)
        Object.assign(
          current,
          normalizeGuest({
            ...current,
            ...result,
            order_item: { ticket_name: current.type, registration_schema: current.schema },
            ticket: { public_id: current.ticketPublicId },
          }),
        )
      if (active) {
        for (const collection of [guests.value, purchaseGuests.value]) {
          const other = collection.find((row) => row.id === current.id)
          if (other && other !== current) Object.assign(other, current)
        }
      }
      channel?.postMessage('refresh')
      return { ok: true, message: 'Guest details updated.' }
    } catch (err) {
      if (err?.response?.status === 409) await loadAttendees()
      return {
        ok: false,
        message: api.operationsError(err, 'We couldn’t save your changes. Please try again.'),
      }
    } finally {
      busy.value = false
    }
  }
  async function lookup(token, entranceId, direction = 'in') {
    return api.lookupAdmission(eventId, {
      token: token.trim(),
      entrance_id: Number(entranceId),
      direction,
    })
  }
  async function recordMovement(token, kind, entranceId, count = 1) {
    if (busy.value) return { ok: false, message: 'Please wait for the current scan.' }
    const input = {
      token: token.trim(),
      direction: kind,
      entrance_id: Number(entranceId),
      count: Number(count),
    }
    const fingerprint = fingerprintUuid(JSON.stringify(input), fingerprintUuid.URL)
    if (!pending) {
      try {
        const saved = JSON.parse(sessionStorage.getItem(pendingKey) || 'null')
        if (saved?.fingerprint) {
          if (saved.fingerprint !== fingerprint)
            return {
              ok: false,
              message:
                'A previous scan is unconfirmed. Retry the original credential, direction and count before recording another movement.',
            }
          pending = { fingerprint, payload: { ...input, request_key: saved.request_key } }
        }
      } catch {
        return {
          ok: false,
          message:
            'Scan retry storage is unavailable. Restore browser storage before recording admission.',
        }
      }
    }
    if (pending && pending.fingerprint !== fingerprint)
      return {
        ok: false,
        message:
          'The previous scan is unconfirmed. Retry that same scan before recording another movement.',
      }
    pending ||= { fingerprint, payload: { ...input, request_key: uuid() } }
    busy.value = true
    try {
      sessionStorage.setItem(
        pendingKey,
        JSON.stringify({ fingerprint, request_key: pending.payload.request_key }),
      )
      const result = await api.recordAdmission(eventId, pending.payload)
      pending = null
      sessionStorage.removeItem(pendingKey)
      await refresh()
      channel?.postMessage('refresh')
      return {
        ...result,
        ok: result.outcome === 'recorded',
        message:
          result.outcome === 'recorded'
            ? result.direction === 'in'
              ? `${result.count} ${result.count === 1 ? 'entry' : 'entries'} recorded.`
              : `${result.count} ${result.count === 1 ? 'exit' : 'exits'} recorded.`
            : {
                event_inactive: 'This event is not active. No movement was recorded.',
                entrance_closed: 'This entrance is closed for entry. No movement was recorded.',
                insufficient_admission_entitlement:
                  'That count is not available for this ticket. Check its current entry and exit status. No movement was recorded.',
              }[result.reason] ||
              'No movement was recorded. Check the ticket status before trying again.',
      }
    } catch (err) {
      if (err?.response && err.response.status < 500) {
        pending = null
        sessionStorage.removeItem(pendingKey)
      }
      return {
        ok: false,
        message: api.operationsError(
          err,
          'The scan is unconfirmed. Check your connection and retry the same scan; no successful admission has been confirmed.',
        ),
      }
    } finally {
      busy.value = false
    }
  }
  async function persistEntrance(id, input) {
    const result = await api.saveEntrance(eventId, id, input)
    if (active) {
      const index = entrances.value.findIndex((e) => e.id === result.id)
      if (index < 0) entrances.value.push({ ...result, contacts: [], aliases: [] })
      else entrances.value[index] = { ...result, contacts: [], aliases: [] }
    }
    channel?.postMessage('refresh')
    return result
  }
  return {
    guests,
    orders,
    movements,
    entrances,
    context,
    mode,
    photos,
    activity,
    alerts,
    loading,
    attendeesLoading,
    purchasesLoading,
    historyLoading,
    error,
    busy,
    attendeePage,
    purchasePage,
    salesSummary,
    historyPage,
    loadAttendees,
    loadPurchases,
    loadHistory,
    loadContext,
    setListFilters,
    loadPurchase,
    leavePurchase,
    purchaseDetail,
    purchaseDetailLoading,
    purchaseGuestPage,
    purchaseItemPage,
    findGuest: guest,
    refresh,
    retry: () => (active ? refresh() : window.location.reload()),
    attach,
    detach,
    clear,
    visits,
    inside,
    everArrived,
    guestState,
    ticketsFor,
    orderFor,
    orderTotal: (order) => order?.amountMinor ?? 0,
    setMode: () => {},
    saveAlert: (id, value) => {
      if (!isStaticMode()) return false
      try {
        const next = { ...alerts.value, [id]: value }
        saveStaticPreferences(`attendees:${eventId}`, { photos: photos.value, alerts: next })
        alerts.value = next
        return true
      } catch {
        return false
      }
    },
    savePhoto: (id, value) => {
      if (!isStaticMode()) return false
      try {
        const next = { ...photos.value, [id]: value }
        saveStaticPreferences(`attendees:${eventId}`, { photos: next, alerts: alerts.value })
        photos.value = next
        return true
      } catch {
        return false
      }
    },
    updateGuest,
    lookup,
    recordMovement,
    persistEntrance,
    resend: async (id) => api.resendTicket(eventId, id),
    exportGuests: (q) =>
      api.exportAttendees(eventId, {
        ...queries.attendees,
        q: q || undefined,
        page: undefined,
        per_page: undefined,
      }),
    canManage: computed(() => context.value?.role === 'owner'),
  }
}
