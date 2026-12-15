<script setup>
import MoneyAmount from '@/components/MoneyAmount.vue'
import WorkspaceTabEmoji from './WorkspaceTabEmoji.vue'
import AuthenticatedEmoji from '@/components/AuthenticatedEmoji.vue'
import AuthenticatedPageSkeleton from '@/components/AuthenticatedPageSkeleton.vue'
import SkeletonTableRows from '@/components/SkeletonTableRows.vue'
import { usePageLoading } from '@/composables/usePageLoading'
import { useMinimumLoading } from '@/composables/useMinimumLoading'
import { pngIconUrl } from '@/constants/pngIcons'
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

import { formatMoneyMinor } from '@/utils/dashboardFormat'
import { useWorkspaceAttendees, visitDate, visitSessions } from './attendeesModel'
import WorkspaceCopyButton from './WorkspaceCopyButton.vue'
import WorkspaceGuestCard from './WorkspaceGuestCard.vue'
import { getPurchaseSources, operationsError } from '@/services/eventOperationsService'
import { tierKey, connectedReportFilters } from './earningsModel'
import { saleArrival, saleProducts, saleAmount } from './attendeeFormat'
import { buyerName, buyerShortName, guestName, saleDescription } from './saleDetailsCopy'

const props = defineProps({
  page: String,
  overview: Object,
  eventId: [Number, String],
  context: String,
})
const emit = defineEmits(['navigate', 'notify', 'scan'])
const route = useRoute()
const listPage = computed(
  () => ['attendees', 'purchase'].includes(props.page) && props.context !== 'door',
)
const salePanelOpen = computed(() => listPage.value && Boolean(route.query.order))
const salePanel = ref(null)
const attendeeList = ref(null)
const salePanelClose = ref(null)
const compactSaleLayout = ref(false)
const saleLayerStyle = ref({})
const saleBannerTop = ref(0)
const listPaneScrolled = ref(false)
function scrollAttendeePane(event) {
  listPaneScrolled.value = event.currentTarget.scrollTop > 0
}
let saleMedia
let saleHeaderResize
let saleShellChanges
function updateSaleLayout() {
  compactSaleLayout.value = Boolean(saleMedia?.matches)
  const shell = attendeeList.value?.closest('.event-workspace')
  const header = shell?.querySelector('.topbar')
  if (!header) return
  const bounds = header.getBoundingClientRect()
  const banner = shell.querySelector('#nx-bar')
  saleBannerTop.value = Math.max(0, banner?.getBoundingClientRect().bottom || 0)
  saleLayerStyle.value = {
    top: `${Math.max(0, !compactSaleLayout.value && Number.isFinite(bounds.height) ? saleBannerTop.value + bounds.height : bounds.bottom)}px`,
    left: `${Math.max(0, bounds.left)}px`,
  }
}
let saleTrigger = null
function closeSalePanel() {
  const query = { ...route.query }
  for (const key of ['view', 'order', 'guest', 'history', 'ticket']) delete query[key]
  emit('navigate', { view: 'attendees', ...query })
}
function salePanelKeys(event) {
  if (event.key !== 'Escape' || event.defaultPrevented || event.target.closest('dialog')) return
  event.preventDefault()
  closeSalePanel()
}
watch(salePanelOpen, async (open) => {
  await nextTick()
  if (open) {
    updateSaleLayout()
    salePanelClose.value?.focus({ preventScroll: true })
  } else if (saleTrigger?.isConnected) saleTrigger.focus({ preventScroll: compactSaleLayout.value })
  else attendeeList.value?.focus({ preventScroll: compactSaleLayout.value })
})
watch(
  () => route.query.order,
  async () => {
    await nextTick()
    if (salePanel.value) salePanel.value.scrollTop = 0
  },
)
const model = useWorkspaceAttendees(props.eventId, props.overview.event?.ticket_mode)
const { guests, orders, mode, photos } = model
const pageSkeleton = usePageLoading({
  pending: () =>
    model.loading.value ||
    model.purchaseDetailLoading.value ||
    (props.page === 'checkin' && model.historyLoading.value),
  key: () => [props.page, route.query.order, route.query.history, route.query.ticket].join(':'),
})
const recordsSkeleton = useMinimumLoading(model.purchasesLoading)
const free = computed(() => mode.value === 'free')
const event = computed(() => props.overview.event || {})
const recordWord = computed(() => (free.value ? 'registration' : 'sale'))
const search = ref(''),
  tier = ref('all'),
  arrival = ref('all'),
  attendeeSource = ref('all'),
  attendeeCode = ref(''),
  attendeeChannel = ref('')
const sourceChoices = ref([])
const sourceChoicePage = ref(0)
const sourceChoiceLastPage = ref(1)
const sourceChoicesLoading = ref(false)
const sourceChoicesError = ref('')
let sourceChoiceRequest = 0
async function loadSourceChoices(page = 1) {
  const kind = attendeeSource.value
  const request = ++sourceChoiceRequest
  if (kind === 'all') return
  sourceChoicesLoading.value = true
  sourceChoicesError.value = ''
  try {
    const result = await getPurchaseSources(props.eventId, { kind, page })
    if (request !== sourceChoiceRequest) return
    sourceChoices.value = page === 1 ? result.data : [...sourceChoices.value, ...result.data]
    sourceChoicePage.value = result.current_page
    sourceChoiceLastPage.value = result.last_page
  } catch (failure) {
    if (request === sourceChoiceRequest) {
      if ([401, 403].includes(failure.response?.status)) sourceChoices.value = []
      sourceChoicesError.value = operationsError(
        failure,
        "We couldn't load these filters. Please try again.",
      )
    }
  } finally {
    if (request === sourceChoiceRequest) sourceChoicesLoading.value = false
  }
}
watch(
  () => [props.eventId, attendeeSource.value],
  () => {
    sourceChoices.value = []
    sourceChoicePage.value = 0
    sourceChoicesLoading.value = false
    void loadSourceChoices()
  },
  { immediate: true },
)
onBeforeUnmount(() => {
  sourceChoiceRequest++
})
function chooseSource(value) {
  navigate('attendees', {
    source: attendeeSource.value,
    ...(value ? (attendeeSource.value === 'discount' ? { code: value } : { channel: value }) : {}),
  })
}
watch(
  () => [props.page, route.query.source, route.query.code, route.query.channel, route.query.tier],
  () => {
    if (!listPage.value) return
    attendeeSource.value = ['discount', 'social'].includes(route.query.source)
      ? route.query.source
      : 'all'
    if (free.value && attendeeSource.value === 'discount') attendeeSource.value = 'all'
    attendeeCode.value =
      attendeeSource.value === 'discount' ? String(route.query.code || '').toUpperCase() : ''
    attendeeChannel.value =
      attendeeSource.value === 'social' ? String(route.query.channel || '').toLowerCase() : ''
    if (route.query.tier) {
      const selectedType = (props.overview.ticket_types || []).find((type) =>
        [String(type.id), type.name, tierKey(type)].includes(String(route.query.tier)),
      )
      tier.value = selectedType?.name || String(route.query.tier)
      search.value = ''
      arrival.value = 'all'
    }
  },
  { immediate: true },
)
const weeklyOnly = computed(() => route.query.period === 'week')
const connectedFilters = computed(() => connectedReportFilters(route.query))
const sourceOrders = computed(() => orders.value)
const filteredOrders = computed(() => sourceOrders.value)
const salesSummary = computed(() => model.salesSummary.value)
const count = (value) =>
  value == null ? 'Not available' : new Intl.NumberFormat('en-NG').format(value)
const hasFilters = computed(() =>
  Boolean(
    search.value ||
      tier.value !== 'all' ||
      arrival.value !== 'all' ||
      attendeeSource.value !== 'all' ||
      weeklyOnly.value ||
      Object.keys(connectedFilters.value).length,
  ),
)
// The attendee endpoint is paginated; never invent names for guests outside this page.
const guestsByOrder = computed(() => {
  const grouped = new Map()
  for (const guest of guests.value) {
    const list = grouped.get(guest.orderPublicId) || []
    list.push(guest)
    grouped.set(guest.orderPublicId, list)
  }
  return grouped
})
function guestPreview(order) {
  const total = Number(order.guestPlaces ?? order.people)
  if (!Number.isFinite(total) || total <= 1) return null
  const known = guestsByOrder.value.get(order.id) || []
  const visible = known.slice(0, total)
  return {
    total,
    guests: visible.map((guest) => ({
      ...guest,
      name: guest.originalName?.trim() || 'Unnamed guest',
    })),
    remaining: Math.max(0, total - visible.length),
  }
}
const selectedOrder = computed(() =>
  model.purchaseDetail.value?.id === route.query.order ? model.purchaseDetail.value : null,
)
const paymentStatus = computed(
  () =>
    ({
      paid: 'Paid',
      registered: 'Registered',
      pending: 'Pending',
      pending_payment: 'Pending',
      payment_failed: 'Failed',
      payment_review: 'Under review',
      failed: 'Failed',
      expired: 'Expired',
      cancelled: 'Cancelled',
      partially_refunded: 'Partially refunded',
      refunded: 'Refunded',
      review: 'Under review',
    })[selectedOrder.value?.payment] || 'Not available',
)
const purchaseGuests = computed(() => model.ticketsFor(selectedOrder.value))
const doorGuest = computed(() =>
  purchaseGuests.value.find(
    (guest) => guest.id === String(route.query.guest || route.query.doorGuest),
  ),
)
const historyGuest = computed(() => model.findGuest(route.query.history))
const sessions = computed(() => visitSessions(model.visits(historyGuest.value?.id)).reverse())
const receiptFacts = computed(() =>
  selectedOrder.value
    ? [
        ['Order number', selectedOrder.value.id],
        ['When they bought', visitDate(selectedOrder.value.purchased, event.value.timezone)],
        ["You're expecting", count(selectedOrder.value.expectedGuests)],
        ...(free.value && props.context === 'door'
          ? []
          : [['They paid', saleAmount(selectedOrder.value)]]),
      ]
    : [],
)
const money = (value, currency = selectedOrder.value?.currency) =>
  value == null || !currency
    ? 'Not available'
    : formatMoneyMinor(value, currency, { fractionDigits: 2 })
function loadReceipt(page = 1, itemPage = 1) {
  return model.loadPurchase(String(route.query.order), { page, item_page: itemPage })
}
const initials = (name) =>
  String(name)
    .split(/\s+/)
    .filter(Boolean)
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
const notify = (text) => emit('notify', text)
function navigationQuery(view, query = {}) {
  if (props.context !== 'door') {
    if (view === 'attendees' && route.query.returnDiscount)
      return {
        view: 'share',
        tab: 'discounts',
        screen: 'discount',
        code: String(route.query.returnDiscount),
      }
    return {
      view,
      ...(route.query.returnDiscount ? { returnDiscount: route.query.returnDiscount } : {}),
      ...query,
    }
  }
  const back = route.query.returnEntrance ? { returnEntrance: route.query.returnEntrance } : {}
  if (view === 'attendees')
    return {
      view: 'checkin',
      ...(route.query.returnEntrance ? { entrance: route.query.returnEntrance } : {}),
    }
  const id =
    query.history || query.guest || orders.value.find((o) => o.id === query.order)?.ticketIds[0]
  return {
    view: 'checkin',
    ...back,
    ...query,
    ...(id ? { doorGuest: id, guest: id, order: model.orderFor(id)?.id } : {}),
  }
}
function destination(view, query = {}) {
  return `${import.meta.env.BASE_URL}${route.name === 'event-door' ? 'door/' : 'dashboard/events/'}${encodeURIComponent(props.eventId)}?${new URLSearchParams(navigationQuery(view, query))}`
}
function navigate(view, query = {}) {
  emit('navigate', navigationQuery(view, query))
}
function selectSource(source) {
  if (free.value && source === 'discount') return
  if (source === attendeeSource.value && !attendeeCode.value && !attendeeChannel.value) return
  attendeeSource.value = source
  attendeeCode.value = ''
  attendeeChannel.value = ''
  navigate('attendees', source === 'all' ? {} : { source })
}
function resetLocalFilters() {
  search.value = ''
  tier.value = 'all'
  arrival.value = 'all'
  attendeeSource.value = 'all'
  attendeeCode.value = ''
  attendeeChannel.value = ''
}
function clearFilters() {
  resetLocalFilters()
  navigate('attendees')
}
function sourceKeys(event) {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
  event.preventDefault()
  const tabs = [...event.currentTarget.querySelectorAll('[role=tab]')].filter((tab) => !tab.hidden)
  const index = tabs.indexOf(event.target)
  const next =
    event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? tabs.length - 1
        : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length
  tabs[next]?.click()
  tabs[next]?.focus()
}
function matchingGuests(order) {
  const query = search.value.trim().toLowerCase()
  if (!query || [order.id, order.buyer, order.email].some((v) => v.toLowerCase().includes(query)))
    return ''
  return model
    .ticketsFor(order)
    .filter((t) => [t.name, t.email, t.id].some((v) => v.toLowerCase().includes(query)))
    .map((t) => t.name)
    .join(', ')
}
function sourceText(order) {
  if (attendeeSource.value === 'discount') return order.discount?.code || 'No code recorded'
  return (
    (order.socialSources || []).map((source) => source.label || source.code).join(', ') ||
    'No link recorded'
  )
}
function progress(order) {
  if (order.arrivedGuests == null || order.guestPlaces == null) return ''
  if (order.guestPlaces > 0 && order.arrivedGuests === order.guestPlaces) return 'all'
  return order.arrivedGuests > 0 ? 'some' : 'none'
}
function saleRowState(order, guestId) {
  const related = salePanelOpen.value && route.query.order === order.id
  const selected = related && String(route.query.guest || '') === String(guestId || '')
  return { 'sale-row--selected': selected, 'sale-row--related': related && !selected }
}
function openPurchase(order, event, guestId) {
  if (
    event &&
    (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
  )
    return
  event?.preventDefault()
  saleTrigger = event?.currentTarget || null
  emit('navigate', {
    ...route.query,
    view: 'attendees',
    order: order.id,
    guest: guestId || undefined,
  })
  if (salePanelOpen.value && route.query.order === order.id) {
    if (guestId) nextTick(() => jumpToGuest(guestId, false))
    else salePanel.value?.scrollTo({ top: 0, behavior: 'instant' })
  }
}
function openHistory(guest) {
  navigate('checkin', {
    history: guest.id,
    ticket: guest.ticketPublicId,
    order: selectedOrder.value?.id,
    attendeePage: model.attendeePage.value.current_page,
  })
}
const editDialog = ref(null),
  alertDialog = ref(null),
  editing = ref(null),
  alertGuest = ref(null)
const edit = reactive({ name: '', email: '', answers: {} }),
  alert = reactive({ self: '', teammate: '' }),
  editError = ref(''),
  alertError = ref('')
function openEdit(guest) {
  editing.value = guest
  Object.assign(edit, {
    name: guest.originalName || '',
    email: guest.email,
    answers: { ...guest.answers },
  })
  editError.value = ''
  editDialog.value.showModal()
  nextTick(() => editDialog.value?.querySelector?.('[name="name"]')?.focus())
}
async function saveGuest() {
  const result = await model.updateGuest(editing.value.id, edit)
  if (!result.ok) {
    editError.value = result.message
    return
  }
  if (!editDialog.value) return
  editDialog.value.close()
  notify(result.message)
}
function openAlert(guest) {
  alertGuest.value = guest
  Object.assign(alert, { self: '', teammate: '', ...model.alerts.value[guest.id] })
  alertError.value = ''
  alertDialog.value.showModal()
}
function saveArrivalAlert() {
  if (
    !model.saveAlert(alertGuest.value.id, {
      self: alert.self.trim(),
      teammate: alert.teammate.trim(),
    })
  ) {
    alertError.value = 'Arrival alerts aren’t connected yet. Your preference hasn’t been saved.'
    return
  }
  alertDialog.value.close()
  notify(
    `Arrival alert preferences saved in this browser for ${alert.teammate ? 'you and your teammate' : 'you'}. No emails were sent.`,
  )
}
async function resend(guest) {
  {
    try {
      await model.resend(guest.ticketPublicId)
      notify('The ticket email is queued for the original buyer.')
    } catch {
      notify('We couldn’t resend the ticket. Please try again.')
    }
    return
  }
}
function closeFromBackdrop(event) {
  const dialog = event.currentTarget
  if (event.target !== dialog) return
  const r = dialog.getBoundingClientRect()
  if (
    event.clientX < r.left ||
    event.clientX > r.right ||
    event.clientY < r.top ||
    event.clientY > r.bottom
  )
    dialog.close()
}
const printing = ref(false)
async function printReceipt() {
  printing.value = true
  await nextTick()
  window.print()
}
function finishPrint() {
  printing.value = false
}
const photo = computed(() => photos.value[selectedOrder.value?.id] || '')
const selectedGuest = ref(''),
  sticky = ref(false),
  stickyStyle = ref({}),
  guestTooltip = ref(null)
function syncSticky() {
  guestTooltip.value = null
  if (salePanelOpen.value || props.page !== 'purchase' || purchaseGuests.value.length < 2) {
    sticky.value = false
    return
  }
  const root = document.querySelector('.event-workspace'),
    top = root?.querySelector('.topbar')?.getBoundingClientRect().bottom || 0
  const marker = document.getElementById('rh-v24-purchase-guest-names')
  root?.style.setProperty('--rh-guest-header-bottom', `${Math.max(0, top)}px`)
  sticky.value = Boolean(marker && marker.getBoundingClientRect().top <= top + 24)
  const left = root?.querySelector('.main')?.getBoundingClientRect().left || 0
  stickyStyle.value = {
    top: `${Math.max(0, top)}px`,
    left: `${Math.max(0, left)}px`,
    '--rh-guest-scroll-offset': `${Math.max(0, top) + 88}px`,
  }
  if (sticky.value) {
    let best = purchaseGuests.value[0]?.id
    for (const guest of purchaseGuests.value) {
      const card = document.getElementById(`rh-v25-guest-${guest.id}`)
      if (card?.getBoundingClientRect().top < top + 135) best = guest.id
    }
    selectedGuest.value = best
  }
}
function jumpToGuest(id, smooth = true) {
  if (props.context === 'door') return
  selectedGuest.value = id
  guestTooltip.value = null
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const card = document.getElementById(`rh-v25-guest-${id}`)
  if (salePanelOpen.value && salePanel.value && card) {
    salePanel.value.scrollTo({
      top:
        salePanel.value.scrollTop +
        card.getBoundingClientRect().top -
        salePanel.value.getBoundingClientRect().top -
        16,
      behavior: smooth && !reduced ? 'smooth' : 'instant',
    })
    return
  }
  document
    .getElementById(`rh-v25-guest-${id}`)
    ?.scrollIntoView({ behavior: smooth && !reduced ? 'smooth' : 'instant', block: 'start' })
}
function showTooltip(event, guest) {
  const r = event.currentTarget.getBoundingClientRect()
  guestTooltip.value = {
    name: guestName(guest),
    status: model.guestState(guest.id),
    id: guest.id,
    left: Math.max(12, Math.min(r.right - 220, window.innerWidth - 232)),
    top: r.bottom + 10,
  }
}
function historyUpdates(guest) {
  if (!guest) return []
  return [
    ...model
      .visits(guest.id)
      .slice(-6)
      .reverse()
      .map((v) => ({
        label: v.kind === 'in' ? 'Entered event' : 'Left event',
        time: `${visitDate(v.at, event.value.timezone)}, ${visitDate(v.at, event.value.timezone, true)}`,
      })),
    ...(model.activity.value[guest.id] || []).slice(0, 3).map((v) => ({
      label: 'Guest details updated',
      time: `${visitDate(v.at, event.value.timezone)}, ${visitDate(v.at, event.value.timezone, true)}`,
    })),
    {
      label: free.value ? 'Guest registered' : 'Ticket ordered',
      time: `${visitDate(guest.purchased, event.value.timezone)}, ${visitDate(guest.purchased, event.value.timezone, true)}`,
    },
  ]
}
watch(
  () => [props.page, route.query.order, route.query.guest],
  async () => {
    if (editDialog.value?.open) editDialog.value.close()
    if (alertDialog.value?.open) alertDialog.value.close()
    sticky.value = false
    selectedGuest.value = String(route.query.guest || purchaseGuests.value[0]?.id || '')
    await nextTick()
    if (typeof window !== 'undefined') {
      if ((salePanelOpen.value || props.page === 'purchase') && route.query.guest)
        jumpToGuest(String(route.query.guest), false)
      syncSticky()
    }
  },
)
let searchTimer
function listFilters() {
  const selectedType = (props.overview.ticket_types || []).find((type) =>
    [String(type.id), type.name, tierKey(type)].includes(tier.value),
  )
  return {
    ...connectedFilters.value,
    sales_only: 1,
    q: search.value.trim() || undefined,
    ...(tier.value !== 'all' ? { ticket_type_id: selectedType?.id ?? -1 } : {}),
    ...(arrival.value !== 'all' ? { arrival: arrival.value } : {}),
    ...(weeklyOnly.value
      ? route.query.week
        ? { week: route.query.week }
        : { period: 'week' }
      : {}),
    ...(attendeeSource.value === 'all' ? {} : { source: attendeeSource.value }),
    ...(attendeeCode.value ? { code: attendeeCode.value } : {}),
    ...(attendeeChannel.value ? { channel: attendeeChannel.value } : {}),
  }
}
{
  watch([search, tier, arrival, weeklyOnly], () => {
    clearTimeout(searchTimer)
    searchTimer = setTimeout(() => {
      if (listPage.value) void model.setListFilters(listFilters())
    }, 300)
  })
  watch(
    [() => props.page, () => route.query.order, () => route.query.guest, () => route.query.history],
    () => {
      if (['attendees', 'purchase', 'checkin'].includes(props.page) && route.query.order) {
        void model.loadPurchase(
          String(route.query.order),
          route.query.guest || route.query.history
            ? { attendee_id: route.query.guest || route.query.history }
            : {},
        )
      } else if (listPage.value) {
        model.leavePurchase()
      }
    },
    { immediate: true },
  )
  watch(
    [
      listPage,
      attendeeSource,
      attendeeCode,
      attendeeChannel,
      () => JSON.stringify(connectedFilters.value),
    ],
    () => {
      if (listPage.value) void model.setListFilters(listFilters())
    },
    { immediate: true },
  )
  if (route.query.attendeePage)
    void model.loadAttendees({ page: Number(route.query.attendeePage) || 1 })
  watch(
    () => route.query.history,
    (id) => {
      const ticket = route.query.ticket || model.findGuest(id)?.ticketPublicId
      if (ticket) void model.loadHistory({ page: 1, ticket_public_id: String(ticket) })
    },
    { immediate: true },
  )
}
watch([purchaseGuests, pageSkeleton], async () => {
  if (
    (!salePanelOpen.value && props.page !== 'purchase') ||
    pageSkeleton.value ||
    !route.query.guest
  )
    return
  await nextTick()
  if (typeof window !== 'undefined') jumpToGuest(String(route.query.guest), false)
})
onMounted(() => {
  saleMedia = window.matchMedia('(max-width: 1199px)')
  saleMedia.addEventListener?.('change', updateSaleLayout)
  window.addEventListener('resize', updateSaleLayout, { passive: true })
  updateSaleLayout()
  const shell = attendeeList.value?.closest('.event-workspace')
  const header = shell?.querySelector('.topbar')
  if (header && typeof ResizeObserver !== 'undefined') {
    saleHeaderResize = new ResizeObserver(updateSaleLayout)
    saleHeaderResize.observe(header)
  }
  if (shell && typeof MutationObserver !== 'undefined') {
    saleShellChanges = new MutationObserver(updateSaleLayout)
    saleShellChanges.observe(shell, { childList: true })
  }
  if (salePanelOpen.value) nextTick(() => salePanelClose.value?.focus({ preventScroll: true }))
  // Direct sale links need the list as well as the selected receipt.
  if (salePanelOpen.value) void model.setListFilters(listFilters())
  window.addEventListener('scroll', syncSticky, { passive: true })
  window.addEventListener('resize', syncSticky)
  window.addEventListener('afterprint', finishPrint)
  if ((salePanelOpen.value || props.page === 'purchase') && route.query.guest)
    nextTick(() => jumpToGuest(String(route.query.guest), false))
  syncSticky()
})
onBeforeUnmount(() => {
  saleHeaderResize?.disconnect()
  saleShellChanges?.disconnect()
  saleMedia?.removeEventListener?.('change', updateSaleLayout)
  window.removeEventListener('resize', updateSaleLayout)
  clearTimeout(searchTimer)
  window.removeEventListener('scroll', syncSticky)
  window.removeEventListener('resize', syncSticky)
  window.removeEventListener('afterprint', finishPrint)
})
</script>

<template>
  <AuthenticatedPageSkeleton
    v-if="pageSkeleton && !listPage"
    :aria-label="
      page === 'attendees'
        ? free
          ? 'Loading registrations…'
          : 'Loading purchases…'
        : page === 'purchase'
          ? free
            ? 'Loading registration details…'
            : 'Loading purchase details…'
          : 'Loading check-in history…'
    "
    :variant="
      page === 'attendees' ? 'attendees' : page === 'purchase' ? 'purchase' : 'guest-history'
    "
  />
  <div
    v-show="listPage || !pageSkeleton"
    class="workspace-attendees"
    :class="{
      'workspace-printing-receipt': printing,
      'workspace-attendees--list': listPage,
      'workspace-attendees--split': salePanelOpen,
      'workspace-attendees--layer': salePanelOpen && compactSaleLayout,
      'workspace-attendees--list-scrolled': listPaneScrolled,
    }"
    :style="
      salePanelOpen && !compactSaleLayout
        ? {
            '--sale-desktop-top': saleLayerStyle.top,
            '--sale-desktop-left': saleLayerStyle.left,
            '--sale-banner-top': `${saleBannerTop}px`,
          }
        : undefined
    "
    @click.stop
    @submit.stop
    @keydown.stop
  >
    <section
      ref="attendeeList"
      v-show="listPage"
      data-route="attendees"
      class="rh-screen rh-v19-attendees"
      aria-label="Attendees"
      tabindex="0"
      :inert="salePanelOpen && compactSaleLayout"
      :aria-hidden="salePanelOpen && compactSaleLayout ? 'true' : undefined"
      @scroll.passive="scrollAttendeePane"
    >
      <header class="rh-promotion-header rh-workspace-tab-header">
        <div
          class="rh-attendee-source-tabs rh-tabbar rh-hero-tabs rh-workspace-tabs"
          role="tablist"
          aria-label="Filter guest list by purchase source"
          @keydown="sourceKeys"
        >
          <button
            v-for="[source, label] in [
              ['all', free ? 'All registrations' : 'All sales'],
              ['discount', 'Discount codes'],
              ['social', 'Sharing links'],
            ]"
            :key="source"
            :hidden="free && source === 'discount'"
            type="button"
            role="tab"
            class="rh-tab"
            :data-rh-attendee-source="source"
            :aria-selected="attendeeSource === source"
            :tabindex="attendeeSource === source ? 0 : -1"
            @click="selectSource(source)"
          >
            <WorkspaceTabEmoji
              :name="
                { all: free ? 'people' : 'document', discount: 'discount', social: 'link' }[source]
              "
            />
            {{ label }}
          </button>
        </div>
      </header>
      <AuthenticatedPageSkeleton v-if="model.loading.value" variant="attendees" />
      <div v-show="!model.loading.value" style="display: contents">
        <p v-if="model.error.value" role="alert" class="rh-note">
          {{ model.error.value }}
          <button type="button" class="rh-row-button" @click="model.retry">Try again</button>
        </p>
        <div class="rh-summary-grid rh-v19-summary" :data-summary-source="attendeeSource">
          <article class="rh-summary-card">
            <span id="rh-attendee-bookings-label"
              ><AuthenticatedEmoji :name="free ? 'people' : 'document'" />{{
                free ? 'Your guests have made' : "You've made"
              }}</span
            >
            <strong id="rh-v19-bookings-total">{{ count(salesSummary?.sales) }}</strong>
            <span>{{
              free
                ? salesSummary?.sales === 1
                  ? 'Registration'
                  : 'Registrations'
                : salesSummary?.sales === 1
                  ? 'Ticket sale'
                  : 'Ticket sales'
            }}</span>
          </article>
          <article class="rh-summary-card">
            <span id="rh-attendee-tickets-label"
              ><AuthenticatedEmoji name="people" />You're expecting</span
            >
            <strong id="rh-v19-tickets-total">{{ count(salesSummary?.guests) }}</strong>
            <span>{{
              salesSummary?.guests === 1 ? 'Guest at your event' : 'Guests at your event'
            }}</span>
          </article>
          <article class="rh-summary-card">
            <span><AuthenticatedEmoji name="door" />You've welcomed</span>
            <strong id="rh-v19-checked-total">{{ count(salesSummary?.arrived) }}</strong>
            <span>{{
              salesSummary?.guests == null
                ? 'Guest total is not available'
                : `Out of ${count(salesSummary.guests)} ${salesSummary.guests === 1 ? 'guest' : 'guests'}`
            }}</span>
          </article>
        </div>
        <div
          class="rh-v19-table-heading rh-card-heading rh-card-heading--plain rh-card-heading--stacked"
        >
          <h2 id="rh-purchases-heading">
            <AuthenticatedEmoji name="document" />{{ free ? 'Registrations' : 'All sales' }}
          </h2>
          <p id="rh-attendee-list-description">
            {{
              free
                ? 'Registrations and guests match your filters.'
                : 'Sales and guests match your filters.'
            }}
          </p>
        </div>
        <div
          class="rh-module rh-v19-bookings-module"
          role="region"
          aria-labelledby="rh-purchases-heading"
        >
          <div class="rh-table-scroll rh-v19-scroll">
            <table class="rh-data-table rh-v19-table">
              <caption class="rh-sr">
                {{
                  free
                    ? 'Registrations and guest arrival status.'
                    : 'Sales and guest arrival status.'
                }}
              </caption>
              <thead>
                <tr>
                  <th class="rh-purchase-buyer-head" scope="col">
                    <div class="rh-purchase-column-label">
                      {{ free ? 'Registered by' : 'Who bought' }}
                    </div>
                    <button
                      v-if="hasFilters"
                      id="rh-v19-clear-filters"
                      class="rh-v19-clear"
                      type="button"
                      @click="clearFilters"
                    >
                      Clear filters
                    </button>
                  </th>
                  <th class="rh-purchase-ticket-head" scope="col">
                    <div class="rh-purchase-column-label">
                      {{ free ? 'What they registered for' : 'What they bought' }}
                    </div>
                  </th>
                  <th scope="col" class="rh-purchase-amount-head">
                    <div class="rh-purchase-column-label">Amount paid</div>
                  </th>
                  <th class="rh-purchase-arrival-head" scope="col">
                    <div class="rh-purchase-column-label">Who's arrived</div>
                  </th>
                  <th class="rh-purchase-date-head" scope="col">
                    <div class="rh-purchase-column-label">
                      {{
                        attendeeSource === 'discount'
                          ? 'Discount code'
                          : attendeeSource === 'social'
                            ? 'Sharing link'
                            : free
                              ? 'Registered on'
                              : 'When they bought'
                      }}
                    </div>
                    <template v-if="attendeeSource !== 'all'">
                      <label class="rh-field rh-compact-select">
                        <span class="rh-sr">{{
                          attendeeSource === 'discount'
                            ? 'Filter by discount code'
                            : 'Filter by social link'
                        }}</span>
                        <select
                          :value="attendeeSource === 'discount' ? attendeeCode : attendeeChannel"
                          :disabled="sourceChoicesLoading && !sourceChoices.length"
                          @change="chooseSource($event.target.value)"
                        >
                          <option value="">
                            {{
                              attendeeSource === 'discount'
                                ? 'All discount codes'
                                : 'All social links'
                            }}
                          </option>
                          <option
                            v-if="
                              (attendeeCode || attendeeChannel) &&
                              !sourceChoices.some(
                                (choice) =>
                                  (choice.code || choice.source_code) ===
                                  (attendeeCode || attendeeChannel),
                              )
                            "
                            :value="attendeeCode || attendeeChannel"
                          >
                            {{ attendeeCode || attendeeChannel }}
                          </option>
                          <option
                            v-for="choice in sourceChoices"
                            :key="choice.id"
                            :value="choice.code || choice.source_code"
                            :class="{
                              'rh-source-unavailable':
                                choice.status && choice.status !== 'available',
                            }"
                          >
                            {{
                              choice.code
                                ? `${choice.code}${choice.partner ? ` · ${choice.partner}` : ''}${choice.status !== 'available' ? ` (${choice.status})` : ''}`
                                : choice.label
                            }}
                          </option>
                        </select>
                      </label>
                      <small v-if="sourceChoicesLoading" role="status">Loading filters...</small>
                      <button
                        v-else-if="sourceChoicesError"
                        type="button"
                        @click="loadSourceChoices(sourceChoicePage || 1)"
                      >
                        Retry filters
                      </button>
                      <button
                        v-else-if="sourceChoicePage < sourceChoiceLastPage"
                        type="button"
                        @click="loadSourceChoices(sourceChoicePage + 1)"
                      >
                        Load more filters
                      </button>
                      <small v-if="sourceChoicesError" role="alert">{{ sourceChoicesError }}</small>
                    </template>
                  </th>
                  <th class="rh-th-action rh-purchase-details-head" scope="col"></th>
                </tr>
              </thead>
              <SkeletonTableRows v-if="recordsSkeleton" :columns="6" />
              <tbody v-show="!recordsSkeleton" id="rh-attendee-rows">
                <template v-for="order in filteredOrders" :key="order.id">
                  <tr
                    class="rh-v19-booking-row"
                    :class="[
                      saleRowState(order),
                      { 'sale-group-row sale-group-start': Boolean(guestPreview(order)) },
                    ]"
                  >
                    <td
                      :data-label="free ? 'Registered by' : 'Who bought'"
                      class="rh-v19-buyer-cell"
                    >
                      <div class="rh-table-person">
                        <span class="rh-initial">{{ initials(order.buyer) }}</span>
                        <div class="rh-person-copy rh-table-entity">
                          <strong>{{ order.buyer }}</strong>
                          <div class="rh30-buyer-email">
                            <small>{{ order.email }}</small
                            ><WorkspaceCopyButton
                              class="rh30-inline-email-copy"
                              compact
                              :value="order.email"
                              :label="`Copy email for ${order.buyer}`"
                              @notify="
                                notify(
                                  $event === 'Copied to your clipboard.' ? 'Email copied' : $event,
                                )
                              "
                            />
                          </div>
                          <small v-if="guestPreview(order)" class="rh-buyer-guest-count"
                            >{{ guestPreview(order).total }} guests in this purchase</small
                          >
                          <small v-if="matchingGuests(order)" class="rh-v19-guest-match"
                            >Guest: {{ matchingGuests(order) }}</small
                          >
                        </div>
                      </div>
                    </td>
                    <td :data-label="free ? 'What they registered for' : 'What they bought'">
                      <template v-for="(product, index) in saleProducts(order, free)" :key="index">
                        <strong>{{ product.quantity }}</strong
                        ><small class="rh-attendee-ticket-types">{{ product.description }}</small>
                      </template>
                    </td>
                    <td data-label="Amount paid">
                      <MoneyAmount :text="saleAmount(order)" /><small v-if="order.refundedMinor > 0"
                        >After refund</small
                      >
                    </td>
                    <td data-label="Who's arrived">
                      <span class="rh-v19-progress" :class="progress(order)"
                        ><span class="rh-v19-progress-dot" aria-hidden="true" />{{
                          saleArrival(order.arrivedGuests, order.guestPlaces)
                        }}</span
                      >
                    </td>
                    <td
                      :data-label="
                        attendeeSource === 'discount'
                          ? 'Discount code'
                          : attendeeSource === 'social'
                            ? 'Sharing link'
                            : free
                              ? 'Registered'
                              : 'When they bought'
                      "
                    >
                      <template v-if="attendeeSource !== 'all'">
                        <strong>{{ sourceText(order) }}</strong>
                        <small v-if="attendeeSource === 'discount' && order.discount?.partner"
                          >{{
                            order.discount.partner_is_historical ? 'Creator' : 'Current creator'
                          }}: {{ order.discount.partner }}</small
                        >
                      </template>
                      <template v-else>
                        <strong>{{ visitDate(order.purchased, event.timezone) }}</strong>
                        <small>{{ visitDate(order.purchased, event.timezone, true) }}</small>
                      </template>
                    </td>
                    <td data-label="Details" class="rh-v19-action-cell">
                      <a
                        class="rh-v19-detail-button rh-v22-view-btn"
                        :href="
                          destination('attendees', {
                            ...route.query,
                            view: 'attendees',
                            order: order.id,
                            guest: undefined,
                          })
                        "
                        :aria-current="
                          saleRowState(order)['sale-row--selected'] ? 'true' : undefined
                        "
                        aria-controls="attendee-sale-panel"
                        :aria-label="`View ${recordWord} for ${order.buyer}`"
                        @click="openPurchase(order, $event)"
                        >View {{ recordWord }}</a
                      >
                    </td>
                  </tr>
                  <tr
                    v-for="(guest, guestIndex) in guestPreview(order)?.guests || []"
                    :key="guest.id"
                    class="rh-v19-booking-row rh-attendee-child-row sale-group-row"
                    :class="[
                      saleRowState(order, guest.id),
                      {
                        'sale-group-end':
                          guestIndex === guestPreview(order).guests.length - 1 &&
                          !guestPreview(order).remaining,
                      },
                    ]"
                  >
                    <td data-label="Attendee" class="rh-v19-buyer-cell">
                      <div class="rh-table-person">
                        <span class="rh-initial">{{ initials(guest.name) }}</span>
                        <div class="rh-person-copy rh-table-entity">
                          <strong>{{ guest.name }}</strong>
                          <small>Attendee in {{ order.buyer }}'s purchase</small>
                          <small v-if="guest.email && guest.email !== order.email">{{
                            guest.email
                          }}</small>
                        </div>
                      </div>
                    </td>
                    <td data-label="Ticket">
                      <strong>{{ guest.type }}</strong
                      ><small>1 guest</small>
                    </td>
                    <td data-label="Amount paid"><small>Included in purchase</small></td>
                    <td data-label="Who's arrived">
                      <span class="rh-v19-progress"
                        ><span class="rh-v19-progress-dot" aria-hidden="true" />{{
                          guest.inside
                            ? 'Checked in'
                            : Number(guest.entries) > 0
                              ? 'Checked out'
                              : 'Yet to arrive'
                        }}</span
                      >
                    </td>
                    <td :data-label="attendeeSource === 'all' ? 'When they bought' : 'Source'">
                      <template v-if="attendeeSource !== 'all'"
                        ><strong>{{ sourceText(order) }}</strong></template
                      >
                      <template v-else
                        ><strong>{{ visitDate(order.purchased, event.timezone) }}</strong
                        ><small>{{
                          visitDate(order.purchased, event.timezone, true)
                        }}</small></template
                      >
                    </td>
                    <td data-label="Details" class="rh-v19-action-cell">
                      <a
                        class="rh-v19-detail-button rh-v22-view-btn"
                        :href="
                          destination('attendees', {
                            ...route.query,
                            view: 'attendees',
                            order: order.id,
                            guest: guest.id,
                          })
                        "
                        aria-controls="attendee-sale-panel"
                        :aria-current="
                          saleRowState(order, guest.id)['sale-row--selected'] ? 'true' : undefined
                        "
                        :aria-label="`View attendee ${guest.name}, purchased by ${order.buyer}`"
                        @click="openPurchase(order, $event, guest.id)"
                        >View attendee</a
                      >
                    </td>
                  </tr>
                  <tr
                    v-if="guestPreview(order)?.remaining"
                    class="rh-attendee-remaining-row sale-group-row sale-group-end"
                  >
                    <td colspan="6">
                      {{ guestPreview(order).remaining }} more
                      {{ guestPreview(order).remaining === 1 ? 'guest' : 'guests' }} in this
                      purchase. View {{ recordWord }} for details.
                    </td>
                  </tr>
                  <tr v-if="guestPreview(order)" class="sale-group-spacing" aria-hidden="true">
                    <td colspan="6"></td>
                  </tr>
                </template>
                <tr v-if="!filteredOrders.length && !model.error.value">
                  <td colspan="6" class="rh-v19-empty">
                    <template>{{
                      search
                        ? "We couldn't find anyone matching your search."
                        : tier !== 'all' || arrival !== 'all' || weeklyOnly
                          ? 'No sales match your filters.'
                          : attendeeSource === 'discount'
                            ? 'No sales with a discount code to show.'
                            : attendeeSource === 'social'
                              ? free
                                ? 'No registrations through your links to show.'
                                : 'No sales through your links to show.'
                              : free
                                ? 'No registrations to show.'
                                : 'No ticket sales to show.'
                    }}</template>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="rh-module-foot rh-v19-foot">
            <nav class="rh-form-actions" aria-label="Sales pages">
              <button
                class="rh-button rh-button-outline"
                :disabled="model.purchasePage.value.current_page <= 1 || model.loading.value"
                @click="
                  model.loadPurchases({
                    page: model.purchasePage.value.current_page - 1,
                    q: search || undefined,
                  })
                "
                :aria-busy="model.loading.value"
              >
                Previous
              </button>
              <span
                >Page {{ model.purchasePage.value.current_page }} of
                {{ model.purchasePage.value.last_page }} ({{
                  model.purchasePage.value.total
                }}
                ticket {{ model.purchasePage.value.total === 1 ? 'item' : 'items' }})</span
              >
              <button
                class="rh-button rh-button-outline"
                :disabled="
                  model.purchasePage.value.current_page >= model.purchasePage.value.last_page ||
                  model.loading.value
                "
                @click="
                  model.loadPurchases({
                    page: model.purchasePage.value.current_page + 1,
                    q: search || undefined,
                  })
                "
              >
                Next
              </button>
            </nav>
          </div>
        </div>
        <section class="rh-module">
          <div class="rh-card-heading rh-card-heading--stacked">
            <h2><AuthenticatedEmoji name="people" />Your guest list</h2>
            <p class="rh-note">
              Search from the start of a guest’s name or email using the search box above. Purchase
              and guest lists have separate page controls.
            </p>
          </div>
          <div class="rh-table-scroll">
            <table class="rh-data-table">
              <thead>
                <tr>
                  <th>Guest</th>
                  <th>Ticket</th>
                  <th>Check-in</th>
                  <th>Details</th>
                </tr>
              </thead>
              <SkeletonTableRows v-if="model.attendeesLoading.value" :columns="4" :rows="3" />
              <tbody v-else>
                <tr v-for="guest in guests" :key="guest.id">
                  <td>
                    {{ guest.name }}<small>{{ guest.email }}</small>
                  </td>
                  <td>
                    {{ guest.type }}<small>{{ guest.ticketPublicId }}</small>
                  </td>
                  <td>{{ model.guestState(guest.id) }}</td>
                  <td>
                    <button class="rh-row-button" @click="openEdit(guest)">
                      Edit guest details</button
                    ><button class="rh-row-button" @click="openHistory(guest)">
                      Check-in history</button
                    ><button class="rh-row-button" @click="resend(guest)">Resend ticket</button>
                  </td>
                </tr>
                <tr v-if="!guests.length && !model.error.value">
                  <td colspan="4">
                    {{
                      search
                        ? "We couldn't find anyone matching your search."
                        : hasFilters
                          ? 'No guests match your filters.'
                          : event.phase === 'ended'
                            ? 'There are no guests to show for this event.'
                            : "You don't have any guests yet."
                    }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <nav class="rh-form-actions" aria-label="Guest pages">
            <button
              class="rh-button rh-button-outline"
              :disabled="model.attendeePage.value.current_page <= 1"
              @click="
                model.loadAttendees({
                  page: model.attendeePage.value.current_page - 1,
                  q: search || undefined,
                })
              "
            >
              Previous</button
            ><span
              >Page {{ model.attendeePage.value.current_page }} of
              {{ model.attendeePage.value.last_page }} ({{
                model.attendeePage.value.total
              }}
              guests)</span
            ><button
              class="rh-button rh-button-outline"
              :disabled="
                model.attendeePage.value.current_page >= model.attendeePage.value.last_page
              "
              @click="
                model.loadAttendees({
                  page: model.attendeePage.value.current_page + 1,
                  q: search || undefined,
                })
              "
            >
              Next
            </button>
          </nav>
        </section>
      </div>
    </section>

    <section
      v-if="page === 'purchase' && context === 'door'"
      data-route="purchase"
      class="rh-screen rh-v25-page"
      aria-label="Guest details"
    >
      <p v-if="model.error.value" role="alert" class="rh-note">
        {{ model.error.value }}
        <button class="rh-row-button" @click="loadReceipt()">Try again</button>
      </p>
      <WorkspaceGuestCard
        v-if="doorGuest"
        :guest="doorGuest"
        :order="selectedOrder"
        :model="model"
        :free="free"
        :timezone="event.timezone"
        door
        :history-href="
          destination('checkin', {
            history: doorGuest.id,
            ticket: doorGuest.ticketPublicId,
            order: selectedOrder.id,
          })
        "
        @edit="openEdit"
        @resend="resend"
        @history="openHistory"
        @notify="notify"
        @scan="$emit('scan')"
      />
      <p v-else-if="!model.error.value" class="rh-note">
        This guest’s details aren’t available. Go back and choose the guest again.
      </p>
    </section>
    <Transition name="sale-panel">
      <aside
        v-if="salePanelOpen"
        id="attendee-sale-panel"
        class="attendee-sale-panel"
        :style="compactSaleLayout ? saleLayerStyle : { '--sale-header-top': saleLayerStyle.top }"
        :aria-label="free ? 'Registration details' : 'Sale details'"
        @keydown="salePanelKeys"
      >
        <header class="attendee-sale-panel__header">
          <h2>{{ free ? 'Registration details' : 'Sale details' }}</h2>
          <p v-if="route.query.guest && doorGuest" class="attendee-sale-panel__context">
            More about {{ guestName(doorGuest) }}
          </p>
          <button
            ref="salePanelClose"
            type="button"
            class="attendee-sale-panel__close"
            :aria-label="free ? 'Close registration details' : 'Close sale details'"
            @click="closeSalePanel"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              aria-hidden="true"
            >
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </header>
        <div
          ref="salePanel"
          class="attendee-sale-panel__body"
          :aria-busy="pageSkeleton"
          @scroll.passive="syncSticky"
        >
          <AuthenticatedPageSkeleton
            v-if="pageSkeleton"
            variant="purchase"
            :aria-label="free ? 'Loading registration details…' : 'Loading sale details…'"
          />
          <section
            v-else
            data-route="purchase"
            class="rh-screen rh-v22-purchase-page rh-v25-page"
            aria-labelledby="rh-v22-purchase-title"
          >
            <p v-if="model.error.value" class="rh-note" role="alert">
              {{ model.error.value }}
              <button class="rh-row-button" @click="loadReceipt()">Try again</button>
            </p>
            <div class="rh-v25-heading rh-v26-purchase-heading rh28-purchase-hero">
              <div class="rh28-purchase-copy">
                <h1 id="rh-v22-purchase-title">
                  <AuthenticatedEmoji name="ticket" />
                  {{
                    selectedOrder
                      ? free
                        ? 'Sale details'
                        : 'Sale details'
                      : model.error.value
                        ? free
                          ? 'Sale details unavailable'
                          : 'Sale details unavailable'
                        : `We couldn’t find this ${recordWord}`
                  }}
                </h1>
                <p v-if="!selectedOrder">Try again, or go back and choose a {{ recordWord }}.</p>
              </div>
              <div v-if="selectedOrder" class="rh28-photo-wrap">
                <div
                  id="rh28-photo-frame"
                  class="rh28-guest-photo"
                  role="img"
                  :aria-label="
                    photo
                      ? `Photo for ${selectedOrder.buyer}`
                      : `No photo added for ${selectedOrder.buyer}`
                  "
                >
                  <img
                    v-if="photo"
                    id="rh28-buyer-photo"
                    :src="photo"
                    :alt="`Photo of ${selectedOrder.buyer}`"
                  />
                  <div
                    v-else
                    id="rh28-photo-initials"
                    class="rh28-photo-fallback"
                    aria-hidden="true"
                  >
                    {{ initials(selectedOrder.buyer) }}
                  </div>
                </div>
              </div>
            </div>
            <div v-if="selectedOrder" class="rh-v25-all-details">
              <section
                id="rh-v25-purchase-receipt"
                class="rh-module rh-v22-purchase-lead rh-v23-purchase-slip rh-v24-purchase-slip rh-v25-purchase-receipt"
                :aria-label="'Sale details'"
              >
                <div class="rh-v24-receipt-top">
                  <h2>
                    <img class="icon" :src="pngIconUrl('document')" alt="" />{{
                      `${buyerName(selectedOrder)}'s purchase`
                    }}
                  </h2>
                  <button
                    id="rh-v24-print-purchase"
                    class="rh-v24-print-btn"
                    type="button"
                    @click="printReceipt"
                  >
                    <img class="icon" :src="pngIconUrl('printer')" alt="" /><span>{{
                      'Print receipt'
                    }}</span>
                  </button>
                </div>
                <div class="rh-v22-purchase-lead-main">
                  <div>
                    <h2>
                      <AuthenticatedEmoji name="ticket" /> {{ saleDescription(selectedOrder) }}
                    </h2>
                    <div class="rh-v22-buyer-contact">
                      <span class="rh-v26-receipt-buyer">{{ selectedOrder.email }}</span
                      ><WorkspaceCopyButton
                        :value="selectedOrder.email"
                        :label="`Copy ${selectedOrder.buyer}’s email address`"
                        @notify="
                          notify($event === 'Copied to your clipboard.' ? 'Email copied' : $event)
                        "
                      />
                    </div>
                  </div>
                  <span class="rh-v22-paid">{{ paymentStatus }}</span>
                </div>
                <div class="rh-v22-receipt-facts">
                  <div
                    v-for="([label, value], index) in receiptFacts"
                    :key="label"
                    :class="{ 'rh-v24-metric': index > 1 }"
                  >
                    <span
                      ><img
                        class="icon"
                        :src="pngIconUrl(['document', 'calendar', 'people', 'wallet'][index])"
                        alt=""
                      />{{ label }}</span
                    >
                    <div class="rh28-email-line rh-compact-copy">
                      <strong>{{ value }}</strong
                      ><WorkspaceCopyButton
                        v-if="index === 0"
                        :value="value"
                        :label="`Copy ${free ? 'registration' : 'order'} number`"
                        @notify="
                          notify(
                            $event === 'Copied to your clipboard.'
                              ? free
                                ? 'Registration number copied'
                                : 'Order number copied'
                              : $event,
                          )
                        "
                      />
                    </div>
                    <small v-if="index === 2">{{
                      selectedOrder.expectedGuests === 1 ? 'Guest' : 'Guests'
                    }}</small>
                    <small v-if="index === 3">For your event</small>
                  </div>
                </div>
                <div id="rh-v24-purchase-guest-names" class="rh-v24-receipt-guests">
                  <span>See who {{ buyerShortName(selectedOrder) }} booked for</span>
                  <div>
                    <button
                      v-for="guest in purchaseGuests"
                      :key="guest.id"
                      type="button"
                      class="rh-v24-guest-name"
                      @click="openPurchase(selectedOrder, $event, guest.id)"
                    >
                      {{ guestName(guest) }}
                    </button>
                  </div>
                </div>
                <div class="rh-v23-purchase-footer">
                  <span class="rh-wordmark" aria-label="Rush Hour Tickets"
                    ><span class="rh-wordmark-name">Rush Hour</span
                    ><span class="rh-wordmark-tickets">Tickets</span></span
                  ><span>{{ 'Sale details' }}</span>
                </div>
              </section>
              <section class="rh-module rh-booking-items" aria-labelledby="booking-items-heading">
                <div class="rh-card-heading rh-card-heading--stacked">
                  <h2 id="booking-items-heading">
                    <img class="icon" :src="pngIconUrl('ticket')" alt="" />{{
                      `What ${buyerShortName(selectedOrder)} ${!['paid', 'registered', 'partially_refunded', 'refunded'].includes(selectedOrder.payment) ? 'requested' : selectedOrder.complimentary ? 'booked' : 'bought'}`
                    }}
                  </h2>
                </div>
                <p v-if="selectedOrder.discount">
                  They used <strong>{{ selectedOrder.discount.code }}</strong> and saved
                  <MoneyAmount :text="money(selectedOrder.discountMinor)" />.
                </p>
                <div class="rh-table-scroll">
                  <table class="rh-data-table">
                    <thead>
                      <tr>
                        <th>Ticket</th>
                        <th>How many</th>
                        <th>Discount</th>
                        <th>Amount paid</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="line in selectedOrder.lines" :key="line.id">
                        <td>{{ line.ticket_name }}</td>
                        <td>
                          {{ line.quantity
                          }}{{
                            line.unit_type === 'table'
                              ? ` ${line.quantity === 1 ? 'table' : 'tables'} of ${line.people_per_unit}`
                              : ''
                          }}
                        </td>
                        <td><MoneyAmount :text="money(line.discount_minor, line.currency)" /></td>
                        <td>
                          <MoneyAmount :text="money(line.amount_paid_minor, line.currency)" />
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <p v-if="selectedOrder.refundedMinor">
                  <MoneyAmount :text="money(selectedOrder.refundedMinor)" /> has been refunded for
                  this event.
                </p>
                <nav
                  v-if="model.purchaseItemPage.value.last_page > 1"
                  class="rh-form-actions"
                  aria-label="Ticket pages"
                >
                  <button
                    class="rh-button rh-button-outline"
                    :disabled="
                      model.purchaseDetailLoading.value ||
                      model.purchaseItemPage.value.current_page <= 1
                    "
                    @click="
                      loadReceipt(
                        model.purchaseGuestPage.value.current_page,
                        model.purchaseItemPage.value.current_page - 1,
                      )
                    "
                  >
                    Previous tickets
                  </button>
                  <span
                    >Page {{ model.purchaseItemPage.value.current_page }} of
                    {{ model.purchaseItemPage.value.last_page }}</span
                  >
                  <button
                    class="rh-button rh-button-outline"
                    :disabled="
                      model.purchaseDetailLoading.value ||
                      model.purchaseItemPage.value.current_page >=
                        model.purchaseItemPage.value.last_page
                    "
                    @click="
                      loadReceipt(
                        model.purchaseGuestPage.value.current_page,
                        model.purchaseItemPage.value.current_page + 1,
                      )
                    "
                  >
                    Next tickets
                  </button>
                </nav>
              </section>
              <nav
                v-if="model.purchaseGuestPage.value.last_page > 1"
                class="rh-form-actions"
                :aria-label="free ? 'Guests in this registration' : 'Guests in this purchase'"
              >
                <button
                  class="rh-button rh-button-outline"
                  :disabled="
                    model.purchaseDetailLoading.value ||
                    model.purchaseGuestPage.value.current_page <= 1
                  "
                  @click="
                    loadReceipt(
                      model.purchaseGuestPage.value.current_page - 1,
                      model.purchaseItemPage.value.current_page,
                    )
                  "
                >
                  Previous guests
                </button>
                <span
                  >Page {{ model.purchaseGuestPage.value.current_page }} of
                  {{ model.purchaseGuestPage.value.last_page }} ·
                  {{ model.purchaseGuestPage.value.total }}
                  {{ model.purchaseGuestPage.value.total === 1 ? 'guest' : 'guests' }} in this
                  {{ recordWord }}</span
                >
                <button
                  class="rh-button rh-button-outline"
                  :disabled="
                    model.purchaseDetailLoading.value ||
                    model.purchaseGuestPage.value.current_page >=
                      model.purchaseGuestPage.value.last_page
                  "
                  @click="
                    loadReceipt(
                      model.purchaseGuestPage.value.current_page + 1,
                      model.purchaseItemPage.value.current_page,
                    )
                  "
                >
                  Next guests
                </button>
              </nav>
              <div id="rh-v25-receipt-end" aria-hidden="true" />
              <div id="rh-v25-primary-guest">
                <WorkspaceGuestCard
                  v-if="purchaseGuests[0]"
                  :guest="purchaseGuests[0]"
                  :hide-heading="
                    salePanelOpen && String(route.query.guest) === purchaseGuests[0].id
                  "
                  :order="selectedOrder"
                  :model="model"
                  :free="free"
                  :timezone="event.timezone"
                  :history-href="
                    destination('checkin', {
                      history: purchaseGuests[0].id,
                      ticket: purchaseGuests[0].ticketPublicId,
                      order: selectedOrder.id,
                    })
                  "
                  @edit="openEdit"
                  @resend="resend"
                  @alert="openAlert"
                  @history="openHistory"
                  @notify="notify"
                />
              </div>
              <section
                v-if="purchaseGuests.length > 1"
                id="rh-v25-other-section"
                class="rh-v25-other-section"
                aria-labelledby="rh-v25-other-heading"
              >
                <div class="rh-v25-other-heading">
                  <div>
                    <span class="rh-v25-section-label">{{
                      free ? 'Also in this registration' : 'Also on this purchase'
                    }}</span>
                    <h2 id="rh-v25-other-heading">
                      <AuthenticatedEmoji name="document" /> {{ purchaseGuests.length - 1 }} more
                      {{ purchaseGuests.length === 2 ? 'guest' : 'guests' }}
                    </h2>
                  </div>
                </div>
                <div id="rh-v25-other-guests">
                  <WorkspaceGuestCard
                    v-for="guest in purchaseGuests.slice(1)"
                    :key="guest.id"
                    :guest="guest"
                    :hide-heading="salePanelOpen && String(route.query.guest) === guest.id"
                    :order="selectedOrder"
                    :model="model"
                    :free="free"
                    :timezone="event.timezone"
                    :history-href="
                      destination('checkin', {
                        history: guest.id,
                        ticket: guest.ticketPublicId,
                        order: selectedOrder.id,
                      })
                    "
                    @edit="openEdit"
                    @resend="resend"
                    @alert="openAlert"
                    @history="openHistory"
                    @notify="notify"
                  />
                </div>
              </section>
            </div>
          </section>
        </div>
      </aside>
    </Transition>

    <section
      v-if="page === 'checkin' && route.query.history"
      data-route="checkin"
      class="rh-screen rh-v22-door"
      aria-labelledby="rh-v26-history-title"
    >
      <div id="rh-v26-history-only">
        <div class="rh-v26-history-heading">
          <h1 id="rh-v26-history-title">
            <AuthenticatedEmoji name="ticket" />
            {{
              historyGuest
                ? historyGuest.name + '’s visits'
                : route.query.ticket
                  ? 'Ticket check-in history'
                  : 'We couldn’t find this guest'
            }}
          </h1>
          <p :role="model.error.value ? 'alert' : undefined">
            {{
              model.error.value ||
              'This history shows check-ins and check-outs for the ticket. One table ticket can cover several guests.'
            }}
          </p>
        </div>
        <template v-if="historyGuest || route.query.ticket"
          ><div v-if="historyGuest" class="rh-v26-history-status">
            <span
              class="rh-v23-signal"
              :class="{ 'is-pulsing': model.inside(historyGuest.id) }"
              aria-hidden="true"
              ><i /></span
            ><span>{{ model.guestState(historyGuest.id) }}</span>
          </div>
          <section class="rh-module rh-v26-visit-card" aria-labelledby="rh-v26-visits-heading">
            <div class="rh-card-heading rh-card-heading--stacked rh-card-heading--inset">
              <h2 id="rh-v26-visits-heading">
                <AuthenticatedEmoji name="ticket" />Check-ins and check-outs
              </h2>
            </div>
            <template
              ><div
                v-for="movement in model.movements.value"
                :key="movement.request_key || movement.at + movement.kind"
                class="rh-v26-visit"
              >
                <strong
                  >{{ movement.kind === 'in' ? 'Checked in' : 'Checked out' }}:
                  {{ movement.count }} {{ movement.count === 1 ? 'guest' : 'guests' }}</strong
                ><span>{{ movement.entrance }}</span
                ><time
                  >{{ visitDate(movement.at, event.timezone) }}
                  {{ visitDate(movement.at, event.timezone, true) }}</time
                >
              </div>
              <p v-if="!model.movements.value.length && !model.error.value" class="rh-note">
                No check-ins or check-outs to show on this page.
              </p>
              <nav class="rh-form-actions" aria-label="Ticket history pages">
                <button
                  class="rh-row-button"
                  :disabled="model.historyPage.value.current_page <= 1"
                  @click="
                    model.loadHistory({
                      page: model.historyPage.value.current_page - 1,
                      ticket_public_id: route.query.ticket,
                    })
                  "
                >
                  Previous</button
                ><span
                  >Page {{ model.historyPage.value.current_page }} of
                  {{ model.historyPage.value.last_page }}</span
                ><button
                  class="rh-row-button"
                  :disabled="
                    model.historyPage.value.current_page >= model.historyPage.value.last_page
                  "
                  @click="
                    model.loadHistory({
                      page: model.historyPage.value.current_page + 1,
                      ticket_public_id: route.query.ticket,
                    })
                  "
                >
                  Next
                </button>
              </nav></template
            >
            <div>
              <div
                v-for="(session, index) in false ? sessions : []"
                :key="session.entry.at + index"
                class="rh-v26-visit"
              >
                <div class="rh-v26-visit-count">Visit {{ sessions.length - index }}</div>
                <div class="rh-v26-visit-time">
                  <span>Entered</span
                  ><strong>{{ visitDate(session.entry.at, event.timezone, true) }}</strong
                  ><small>{{ visitDate(session.entry.at, event.timezone) }}</small>
                </div>
                <div class="rh-v26-visit-time">
                  <span>Left</span
                  ><strong>{{
                    session.exit ? visitDate(session.exit.at, event.timezone, true) : 'Still inside'
                  }}</strong
                  ><small>{{
                    session.exit
                      ? visitDate(session.exit.at, event.timezone)
                      : 'No exit recorded yet'
                  }}</small>
                </div>
              </div>
            </div>
          </section>
          <section
            v-if="historyGuest && false"
            class="rh-module rh-v26-activity-card"
            aria-labelledby="rh-v26-activity-heading"
          >
            <div class="rh-card-heading rh-card-heading--stacked rh-card-heading--inset">
              <h2 id="rh-v26-activity-heading">
                <AuthenticatedEmoji name="calendar" />Recent updates
              </h2>
            </div>
            <ul class="rh-v25-updates-list">
              <li v-for="(item, index) in historyUpdates(historyGuest)" :key="index">
                <span class="rh-v25-update-dot" aria-hidden="true" /><span
                  ><strong>{{ item.label }}</strong
                  ><small>{{ item.time }}</small></span
                >
              </li>
            </ul>
          </section></template
        >
        <p v-else class="rh-note">Go back to Attendees and choose a guest.</p>
      </div>
    </section>

    <div
      v-if="
        page === 'purchase' &&
        context !== 'door' &&
        sticky &&
        selectedOrder &&
        purchaseGuests.length > 1
      "
      id="rh-v21-sticky"
      class="rh-v21-sticky rh-v22-sticky"
      :style="stickyStyle"
    >
      <div class="main-inner rh-v21-sticky-inner">
        <div class="rh-v21-sticky-title">
          <div>
            <small>Viewing guest</small
            ><strong id="rh-v21-sticky-name">{{
              guestName(purchaseGuests.find((g) => g.id === selectedGuest))
            }}</strong>
          </div>
        </div>
        <nav
          id="rh-v21-sticky-guests"
          class="rh-v21-sticky-guests"
          aria-label="Switch guests from this purchase"
        >
          <button
            v-for="guest in purchaseGuests"
            :key="guest.id"
            type="button"
            class="rh-v25-person"
            :class="{
              'is-selected': selectedGuest === guest.id,
              'is-checked': model.inside(guest.id),
            }"
            :aria-current="selectedGuest === guest.id ? 'true' : undefined"
            :aria-label="`See ${guestName(guest)} details`"
            :title="`${guest.name} — ${model.guestState(guest.id)}`"
            :aria-describedby="guestTooltip?.id === guest.id ? 'rh-guest-name-tooltip' : undefined"
            @click="jumpToGuest(guest.id)"
            @mouseenter="showTooltip($event, guest)"
            @focus="showTooltip($event, guest)"
            @mouseleave="guestTooltip = null"
            @blur="guestTooltip = null"
            @keydown.esc="guestTooltip = null"
          >
            <span class="rh-v20-person-icon"
              ><svg viewBox="0 0 24 24" aria-hidden="true">
                <image
                  :href="pngIconUrl('user')"
                  width="24"
                  height="24"
                  preserveAspectRatio="xMidYMid meet"
                /></svg
            ></span>
          </button>
        </nav>
      </div>
    </div>
    <Teleport v-if="guestTooltip" to=".event-workspace"
      ><div
        id="rh-guest-name-tooltip"
        role="tooltip"
        :style="{ left: guestTooltip.left + 'px', top: guestTooltip.top + 'px' }"
      >
        <strong>{{ guestTooltip.name }}</strong
        ><span>{{ guestTooltip.status }}</span>
      </div></Teleport
    >

    <dialog
      ref="editDialog"
      id="rh-v25-edit-dialog"
      class="rh-v25-dialog"
      aria-labelledby="rh-v25-edit-title"
      @click="closeFromBackdrop"
    >
      <form id="rh-v25-edit-form" @submit.prevent="saveGuest">
        <div class="rh-v25-dialog-top">
          <h2 id="rh-v25-edit-title"><AuthenticatedEmoji name="people" />Edit guest details</h2>
          <button
            type="button"
            class="rh-v25-dialog-close"
            aria-label="Close dialog"
            @click="editDialog.close()"
          >
            <svg
              width="1em"
              height="1em"
              viewBox="0 0 24 24"
              aria-hidden="true"
              focusable="false"
              style="vertical-align: middle"
            >
              <image :href="pngIconUrl('close')" width="24" height="24" />
            </svg>
          </button>
        </div>
        <p>Guest number: {{ editing?.id }}</p>
        <label class="rh-field"
          ><span>Full name</span
          ><input
            v-model="edit.name"
            :disabled="
              true &&
              editing?.schema?.length > 0 &&
              !editing.schema.some((field) => field.id === 'name')
            "
            name="name"
            autocomplete="name"
            :required="
              false || editing?.schema?.some((field) => field.id === 'name' && field.required)
            "
            maxlength="200" /></label
        ><label class="rh-field"
          ><span>Email address</span
          ><input
            v-model="edit.email"
            :disabled="
              true &&
              editing?.schema?.length > 0 &&
              !editing.schema.some((field) => field.id === 'email')
            "
            name="email"
            type="email"
            autocomplete="email"
            :required="
              false || editing?.schema?.some((field) => field.id === 'email' && field.required)
            "
            maxlength="255"
        /></label>
        <div class="rh-v26-edit-readonly">
          <div>
            <span>Ticket</span><strong>{{ editing?.type }}</strong>
          </div>
          <div>
            <span>Guest number</span><strong>{{ editing?.id }}</strong>
          </div>
        </div>
        <p class="rh-v26-edit-note">
          {{
            free
              ? 'Update the guest’s details here. The registration contact stays the same.'
              : 'Update the guest’s details here. The ticket buyer’s details stay the same.'
          }}
        </p>
        <p v-if="editError" class="rh-error" role="alert">{{ editError }}</p>
        <div class="rh-v25-edit-controls">
          <button
            class="rh-button rh-button-dark"
            :disabled="model.busy.value"
            type="submit"
            :aria-busy="model.busy.value"
          >
            Save changes</button
          ><button class="rh-button rh-button-outline" type="button" @click="editDialog.close()">
            Cancel
          </button>
        </div>
        <template
          ><label
            v-for="field in (editing?.schema || []).filter(
              (field) => !['name', 'email'].includes(field.id),
            )"
            :key="field.id"
            class="rh-field"
            ><span>{{ field.label }}</span
            ><input
              v-model="edit.answers[field.id]"
              :required="field.required"
              maxlength="2000" /></label
        ></template>
        <p>Your changes apply to this event. The original {{ recordWord }} stays the same.</p>
      </form>
    </dialog>
    <dialog
      ref="alertDialog"
      id="rh-v22-alert-dialog"
      class="rh-v22-dialog"
      aria-labelledby="rh-v22-alert-heading"
      @click="closeFromBackdrop"
    >
      <form id="rh-v22-alert-form" @submit.prevent="saveArrivalAlert">
        <div class="rh-v22-dialog-heading">
          <h2 id="rh-v22-alert-heading">
            <AuthenticatedEmoji name="bell" />Notify me when this guest arrives
          </h2>
          <button
            class="rh-v22-dialog-x"
            aria-label="Close"
            type="button"
            @click="alertDialog.close()"
          >
            <svg
              width="1em"
              height="1em"
              viewBox="0 0 24 24"
              aria-hidden="true"
              focusable="false"
              style="vertical-align: middle"
            >
              <image :href="pngIconUrl('close')" width="24" height="24" />
            </svg>
          </button>
        </div>
        <p>Guest: {{ alertGuest?.name }}</p>
        <label class="rh-field"
          ><span>Your email</span
          ><input
            id="rh-v22-alert-email"
            v-model="alert.self"
            autocomplete="email"
            placeholder="you@yourbusiness.com"
            required
            type="email" /></label
        ><label class="rh-field"
          ><span>Teammate’s email <small>(optional)</small></span
          ><input
            id="rh-v26-alert-teammate"
            v-model="alert.teammate"
            autocomplete="email"
            placeholder="teammate@yourbusiness.com"
            type="email"
        /></label>
        <p class="rh-v22-small-note">
          Arrival alerts aren’t available yet. Your choices won’t be saved.
        </p>
        <p v-if="alertError" class="rh-error" role="alert">{{ alertError }}</p>
        <div class="rh-v22-dialog-buttons">
          <button class="rh-button rh-button-dark" type="submit">Save arrival alert</button
          ><button class="rh-button rh-button-outline" type="button" @click="alertDialog.close()">
            Cancel
          </button>
        </div>
      </form>
    </dialog>
    <Teleport v-if="printing && selectedOrder" to=".event-workspace"
      ><div id="rh-v24-print-sheet" class="workspace-attendee-print">
        <div class="rh-v24-print-brand">
          <span class="rh-wordmark"
            ><span class="rh-wordmark-name">Rush Hour</span
            ><span class="rh-wordmark-tickets">Tickets</span></span
          ><span>{{ 'Sale details' }}</span>
        </div>
        <h1><AuthenticatedEmoji name="document" />{{ 'Sale details' }}</h1>
        <p>
          Payment status: {{ paymentStatus }}. This printout shows tickets from this page; the total
          covers this event.
        </p>
        <div class="rh-v24-print-summary">
          <div>
            <span>{{ free ? 'Registered by' : 'Who bought' }}</span
            ><strong>{{ selectedOrder.buyer }}</strong
            ><small>{{ selectedOrder.email }}</small>
          </div>
          <div>
            <span>{{ free ? 'Registration number' : 'Order number' }}</span
            ><strong>{{ selectedOrder.id }}</strong
            ><small
              >{{ free ? 'Registered' : 'Ordered' }}
              {{ visitDate(selectedOrder.purchased, event.timezone) }} ·
              {{ visitDate(selectedOrder.purchased, event.timezone, true) }}</small
            >
          </div>
        </div>
        <h2>
          <AuthenticatedEmoji name="document" />
          {{
            free
              ? 'Guests included'
              : `Tickets for ${purchaseGuests.length} ${purchaseGuests.length === 1 ? 'guest' : 'guests'} shown on this page`
          }}
        </h2>
        <table class="rh-v24-print-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Ticket</th>
              <th>Quantity</th>
              <th>Guests per ticket</th>
              <th v-if="!free || context !== 'door'">Amount</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(line, index) in selectedOrder.lines" :key="line.id">
              <td>{{ index + 1 }}</td>
              <td>{{ line.ticket_name }}</td>
              <td>{{ line.quantity }}</td>
              <td>{{ line.people_per_unit }}</td>
              <td class="rh-v24-print-money">
                <MoneyAmount :text="money(line.amount_paid_minor, line.currency)" />
              </td>
            </tr>
          </tbody>
        </table>
        <div class="rh-v24-print-totals">
          <span
            >{{ purchaseGuests.length }}
            {{ purchaseGuests.length === 1 ? 'guest' : 'guests' }} shown on this page</span
          >
          <div v-if="!free || context !== 'door'">
            <small>{{ 'They paid' }}</small
            ><strong><MoneyAmount :text="saleAmount(selectedOrder)" fit /></strong>
          </div>
        </div></div
    ></Teleport>
  </div>
</template>

<style scoped>
.rh-compact-select option {
  color: var(--ds-color-text);
}
.rh-compact-select option.rh-source-unavailable {
  color: var(--ds-color-text-muted);
}
@media (max-width: 760px) {
  .rh-v19-table .rh-purchase-date-head:has(select) {
    display: block !important;
  }
}
.workspace-attendees .rh-data-table th,
.workspace-attendees .rh-purchase-column-label,
.workspace-attendees .rh-v25-section-label {
  text-transform: none;
}
.rh-booking-items .rh-table-scroll {
  margin-top: var(--ds-space-24);
}
.rh-booking-items h2 {
  display: flex;
  align-items: center;
  gap: var(--ds-space-8);
}
.rh-booking-items .rh-form-actions {
  margin-top: var(--ds-space-24);
  flex-wrap: wrap;
}
.rh-v22-receipt-facts span > .icon {
  margin-inline-end: var(--ds-space-8);
}
</style>
