<script setup>
import WorkspaceTabEmoji from './WorkspaceTabEmoji.vue'
import AuthenticatedEmoji from '@/components/AuthenticatedEmoji.vue'
import SkeletonTableRows from '@/components/SkeletonTableRows.vue'
import AuthenticatedPageSkeleton from '@/components/AuthenticatedPageSkeleton.vue'
import { usePageLoading } from '@/composables/usePageLoading'
import { useMinimumLoading } from '@/composables/useMinimumLoading'
import { workspaceSkeletonVariant } from './workspaceSkeleton'
import { pngIconUrl } from '@/constants/pngIcons'
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import {
  inviteDoorStaff,
  operationsError,
  getEventStaff,
  revokeEventStaff,
} from '@/services/eventOperationsService'
import QrcodeVue from 'qrcode.vue'

import { useWorkspaceAttendees, visitDate } from './attendeesModel'
import WorkspaceAttendees from './WorkspaceAttendees.vue'
import WorkspaceSupport from './WorkspaceSupport.vue'

const props = defineProps({ eventId: [String, Number], overview: Object })
const emit = defineEmits(['navigate', 'notify', 'refresh'])
const route = useRoute()
const event = computed(() => props.overview.event || {})
const model = useWorkspaceAttendees(props.eventId, event.value.ticket_mode)
const { guests, movements, mode } = model
const free = computed(() => mode.value === 'free')
const notify = (text) => emit('notify', text)
const active = ref(false)
const entrances = model.entrances
const tab = computed(() => (route.query.tab === 'entrances' ? 'entrances' : 'checkin'))
const managing = computed(() => Boolean(route.query.entrance))
const managed = computed(() =>
  entrances.value.find((d) => String(d.id) === String(route.query.entrance)),
)
const adding = computed(() => route.query.entrance === 'new')
const guestPage = computed(() => Boolean(route.query.doorGuest || route.query.history))
const detailPage = computed(() => (route.query.history ? 'checkin' : 'purchase'))
const currentEntrance = ref(entrances.value[0]?.id)
watch(
  entrances,
  (rows) => {
    active.value = rows.some((door) => door.active)
    if (!rows.some((door) => door.id === currentEntrance.value))
      currentEntrance.value = rows.find((door) => door.active)?.id
  },
  { deep: true, immediate: true },
)
watch(
  () => [route.query.entrance, route.query.returnEntrance],
  () => {
    const id = route.query.returnEntrance || route.query.entrance
    const door = entrances.value.find((d) => String(d.id) === String(id))
    if (door) currentEntrance.value = door.id
  },
  { immediate: true },
)
const search = ref(''),
  status = ref('all'),
  ticketType = ref('all'),
  entranceFilter = ref('all'),
  day = ref(''),
  time = ref('')
const tabButtons = ref({})
const belongsTo = (movement, door) =>
  [door.name, ...(door.aliases || [])].includes(movement.entrance)
const entriesAt = (door) =>
  movements.value
    .filter((v) => v.kind === 'in' && belongsTo(v, door))
    .slice()
    .reverse()
const entranceCount = (door) => entriesAt(door).reduce((total, row) => total + row.count, 0)
const admissionSummary = computed(() => model.context.value?.summary)
const totals = computed(() => admissionSummary.value?.totals)
const checkedIn = computed(() => totals.value?.checked_in)
const insideNow = computed(() => totals.value?.inside_now)
const latest = computed(() => admissionSummary.value?.latest_entry)
const canCheckIn = computed(() => entrances.value.some((door) => door.can_check_in))
const selectedEntranceCanCheckIn = computed(() =>
  entrances.value.some(
    (door) => String(door.id) === String(currentEntrance.value) && door.can_check_in,
  ),
)
const stamp = (value) =>
  value
    ? `${visitDate(value, event.value.timezone)}, ${visitDate(value, event.value.timezone, true)}`
    : 'Not arrived'
const latestMessage = computed(() => {
  if (!admissionSummary.value) return 'Getting your latest check-in...'
  if (!latest.value) return 'No one has checked in yet.'
  const { attendee_name: name, count, occurred_at: at } = latest.value
  const who = name
    ? count > 1
      ? `${name} and ${count - 1} ${count === 2 ? 'other guest' : 'other guests'}`
      : name
    : count > 1
      ? `${count} guests`
      : 'A guest'
  const time = visitDate(at, event.value.timezone, true)
    .toLowerCase()
    .replace('am', 'a.m.')
    .replace('pm', 'p.m.')
  return `${who} checked in at ${time}`
})
const lastEntry = (id) => [...model.visits(id)].reverse().find((v) => v.kind === 'in')
const filteredGuests = computed(() => guests.value)
const ticketTypes = computed(() => props.overview.ticket_types || [])
function guestFilters(page = 1) {
  return {
    page,
    q: search.value.trim() || undefined,
    source: 'all',
    code: undefined,
    channel: undefined,
    ticket_type_id: ticketType.value === 'all' ? undefined : ticketType.value,
    arrival_status: status.value === 'all' ? undefined : status.value,
    entrance_id: entranceFilter.value === 'all' ? undefined : entranceFilter.value,
  }
}
if (!guestPage.value && tab.value === 'checkin' && !managing.value)
  void model.setListFilters(guestFilters())
function clearMovementFilters() {
  day.value = ''
  time.value = ''
}
function dateParts(at) {
  const date = new Date(at)
  return {
    day: new Intl.DateTimeFormat('en-CA', {
      timeZone: event.value.timezone || 'Africa/Lagos',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date),
    time: new Intl.DateTimeFormat('en-GB', {
      timeZone: event.value.timezone || 'Africa/Lagos',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(date),
  }
}
const filteredMovements = computed(() =>
  [...movements.value].reverse().filter((v) => {
    const parts = dateParts(v.at),
      selected = entrances.value.find((d) => String(d.id) === entranceFilter.value)
    return (
      (!day.value || parts.day === day.value) &&
      (!time.value || parts.time.slice(0, 2) === time.value.slice(0, 2)) &&
      (!selected || belongsTo(v, selected))
    )
  }),
)
function go(query = {}) {
  emit('navigate', { view: 'checkin', ...query })
}
function href(query = {}) {
  return `${import.meta.env.BASE_URL}${route.name === 'event-door' ? 'door/' : 'dashboard/events/'}${encodeURIComponent(props.eventId)}?${new URLSearchParams({ view: 'checkin', ...query })}`
}
function guestQuery(guest) {
  return {
    doorGuest: guest.id,
    guest: guest.id,
    ...{ attendeePage: model.attendeePage.value.current_page, ticket: guest.ticketPublicId },
    order: model.orderFor(guest.id)?.id,
    ...(managed.value ? { returnEntrance: String(managed.value.id) } : {}),
  }
}
function viewGuest(guest) {
  go(guestQuery(guest))
}
async function activate() {
  {
    try {
      await model.persistEntrance(entrances.value[0]?.id, {
        name: entrances.value[0]?.name || 'Main entrance',
        active: true,
      })
      active.value = true
      notify('Your entrance is ready.')
    } catch (err) {
      notify(operationsError(err, 'The entrance could not be activated. Please try again.'))
    }
    return
  }
}
function changeTab(name) {
  if (name === tab.value) return
  go(name === 'entrances' ? { tab: 'entrances' } : {})
}
function tabKeys(e) {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
  e.preventDefault()
  const next =
    e.key === 'Home'
      ? 'checkin'
      : e.key === 'End'
        ? 'entrances'
        : tab.value === 'checkin'
          ? 'entrances'
          : 'checkin'
  changeTab(next)
  nextTick(() => tabButtons.value[next]?.focus())
}
async function record(guest, kind, entranceId = currentEntrance.value) {
  {
    if (!guest?.ticket_public_id) {
      openScan(entranceId)
      return false
    }
    const result = await model.recordMovement(scanCode.value, kind, entranceId, scanCount.value)
    if (disposed) return result.ok
    scanError.value = result.message
    if (result.ticket_public_id) scanGuest.value = { ...scanGuest.value, ...result }
    if (result.ok) emit('refresh')
    notify(result.message)
    return result.ok
  }
}

const entranceSaving = ref(false)
const staff = ref(null),
  staffBusy = ref(false)
const staffReading = ref(false)
async function loadStaff(page = 1) {
  if (!model.canManage.value) return
  staffBusy.value = true
  staffReading.value = true
  try {
    staff.value = await getEventStaff(props.eventId, page)
  } catch (err) {
    notify(operationsError(err))
  } finally {
    staffBusy.value = false
    staffReading.value = false
  }
}
async function revokeStaff(id, invitation = false) {
  if (staffBusy.value) return
  staffBusy.value = true
  try {
    await revokeEventStaff(props.eventId, id, invitation)
    await loadStaff(staff.value?.meta.current_page || 1)
    notify('Event access revoked.')
  } catch (err) {
    notify(operationsError(err, 'Access could not be revoked.'))
  } finally {
    staffBusy.value = false
  }
}
const entranceForm = reactive({
    name: '',
    contacts: [],
    active: true,
    opens_at: '',
    closes_at: '',
  }),
  formError = ref(''),
  formFeedback = ref('')
const entranceHeading = ref(null)
watch(
  () => route.query.entrance,
  async () => {
    formError.value = ''
    formFeedback.value = ''
    Object.assign(entranceForm, {
      name: managed.value?.name || '',
      active: managed.value?.active ?? true,
      opens_at: (managed.value?.opens_at || '').replace(' ', 'T').slice(0, 16),
      closes_at: (managed.value?.closes_at || '').replace(' ', 'T').slice(0, 16),
      contacts: (managed.value?.contacts || []).map((c) => ({ ...c })),
    })
    if (managing.value) {
      await nextTick()
      entranceHeading.value?.focus()
    }
  },
  { immediate: true },
)
async function saveEntrance() {
  {
    if (entranceSaving.value) return
    entranceSaving.value = true
    formError.value = ''
    try {
      const door = await model.persistEntrance(managed.value?.id, {
        name: entranceForm.name.trim(),
        active: entranceForm.active,
        opens_at: entranceForm.opens_at ? entranceForm.opens_at + 'Z' : null,
        closes_at: entranceForm.closes_at ? entranceForm.closes_at + 'Z' : null,
      })
      const invitationCount = entranceForm.contacts.length
      let failed = false
      const failedContacts = []
      for (const contact of entranceForm.contacts) {
        try {
          await inviteDoorStaff(props.eventId, contact.email.trim(), door.id)
        } catch {
          failed = true
          failedContacts.push(contact)
        }
      }
      entranceForm.contacts = failedContacts
      void loadStaff()
      formFeedback.value = failed
        ? 'Entrance saved. Some staff invitations could not be queued; review them before trying again.'
        : invitationCount
          ? 'Entrance saved. Staff invitations have been queued.'
          : 'Entrance details saved.'
      go({ entrance: String(door.id) })
      notify(formFeedback.value)
    } catch (err) {
      formError.value = operationsError(err, 'Entrance details were not saved. Please try again.')
    } finally {
      entranceSaving.value = false
    }
    return
  }
}
const deleteDialog = ref(null)
async function removeEntrance() {
  {
    const door = managed.value
    if (!door) return
    try {
      await model.persistEntrance(door.id, {
        name: door.name,
        active: false,
        opens_at: door.opens_at || null,
        closes_at: door.closes_at || null,
      })
      deleteDialog.value?.close()
      go({ tab: 'entrances' })
      notify('Entrance deactivated. Its history has been kept.')
    } catch (err) {
      formError.value = operationsError(err, 'The entrance could not be deactivated.')
    }
    return
  }
}
const scanDialog = ref(null),
  scanCode = ref(''),
  scanDirection = ref('in'),
  scanGuest = ref(null),
  scanError = ref(''),
  scanInput = ref(null),
  camera = ref(null),
  scanCount = ref(1),
  lookupBusy = ref(false)
let lookupVersion = 0,
  disposed = false,
  searchTimer
let origin = null
function openScan(doorId) {
  if (doorId) currentEntrance.value = doorId
  origin = document.activeElement
  scanCode.value = ''
  scanGuest.value = null
  scanError.value = ''
  scanDialog.value.showModal()
  nextTick(() => scanInput.value?.focus())
}
async function findTicket(value = scanCode.value) {
  {
    const version = ++lookupVersion,
      code = String(value).trim(),
      entrance = currentEntrance.value
    scanGuest.value = null
    scanError.value = ''
    lookupBusy.value = true
    try {
      const result = await model.lookup(code, entrance, scanDirection.value)
      if (
        !disposed &&
        version === lookupVersion &&
        code === scanCode.value.trim() &&
        entrance === currentEntrance.value
      ) {
        scanGuest.value = {
          ...result,
          id: result.ticket_public_id,
          name: result.ticket_name,
          type: result.ticket_name,
        }
        scanCount.value = 1
      }
    } catch (err) {
      if (!disposed && version === lookupVersion)
        scanError.value = operationsError(
          err,
          'This credential could not be found for this event. Check the code and entrance.',
        )
    } finally {
      if (version === lookupVersion) lookupBusy.value = false
    }
    return
  }
}
function openCamera() {
  scanDialog.value.close()
  camera.value.open('scan')
}
async function cameraFound(id) {
  scanCode.value = id
  await nextTick()
  scanDialog.value.showModal()
  await findTicket(id)
}
const printDoor = ref(null)
const qrValue = (door) => new URL(href({ entrance: String(door.id) }), location.origin).href
async function printEntrance(door) {
  printDoor.value = door
  await nextTick()
  window.print()
}
{
  watch([() => model.canManage.value, tab], () => {
    if (tab.value === 'entrances') void loadStaff()
  })
  watch(managed, (next, previous) => {
    if (next && !previous)
      Object.assign(entranceForm, {
        name: next.name,
        active: next.active,
        opens_at: (next.opens_at || '').replace(' ', 'T').slice(0, 16),
        closes_at: (next.closes_at || '').replace(' ', 'T').slice(0, 16),
      })
  })
  watch(model.movements, async () => {
    if (!scanGuest.value || !scanDialog.value?.open || model.busy.value) return
    const code = scanCode.value,
      entrance = currentEntrance.value,
      version = lookupVersion
    try {
      const current = await model.lookup(code, entrance, scanDirection.value)
      if (!disposed && version === lookupVersion && scanGuest.value)
        scanGuest.value = { ...scanGuest.value, ...current }
    } catch {
      /* The admission action will still require server confirmation. */
    }
  })
  watch(model.context, (value) => {
    if (!value) scanGuest.value = null
  })
  watch(search, () => {
    clearTimeout(searchTimer)
    searchTimer = setTimeout(() => model.loadAttendees(guestFilters()), 300)
  })
  watch([ticketType, status, entranceFilter], () => {
    clearTimeout(searchTimer)
    void model.loadAttendees(guestFilters())
  })
  watch([scanCode, currentEntrance, scanDirection], () => {
    lookupVersion++
    lookupBusy.value = false
    scanGuest.value = null
  })
}
onBeforeUnmount(() => {
  disposed = true
  lookupVersion++
  clearTimeout(searchTimer)
  scanDialog.value?.close()
  deleteDialog.value?.close()
})
const pageSkeleton = usePageLoading({
  pending: model.loading,
  key: () =>
    [
      active.value,
      route.query.tab,
      route.query.entrance,
      route.query.history,
      route.query.doorGuest,
    ].join(':'),
})
const staffSkeleton = useMinimumLoading(staffReading)
const guestsSkeleton = useMinimumLoading(model.attendeesLoading)
const scanSkeleton = useMinimumLoading(lookupBusy)
const movementSkeleton = useMinimumLoading(model.historyLoading)
</script>

<template>
  <AuthenticatedPageSkeleton
    v-if="pageSkeleton && (!active || managing || guestPage)"
    :variant="workspaceSkeletonVariant('checkin', route.query)"
  />
  <div
    v-show="!pageSkeleton || (active && !managing && !guestPage)"
    class="workspace-door-checkin"
    @click.stop
    @submit.stop
    @keydown.stop
  >
    <p v-if="model.error.value" class="rh-note" role="alert">
      {{ model.error.value }}
      <button class="rh-row-button" @click="model.retry">Try again</button>
    </p>
    <template v-if="guestPage">
      <WorkspaceAttendees
        :page="detailPage"
        :context="route.query.doorGuest ? 'door' : undefined"
        :overview="overview"
        :event-id="eventId"
        @navigate="$emit('navigate', $event)"
        @notify="$emit('notify', $event)"
        @scan="openScan()"
      />
    </template>
    <section
      v-else
      class="rh-screen rh-v22-door rh-dc-route"
      data-route="checkin"
      aria-label="Door check-in"
    >
      <div v-if="!active" id="rh-dc-start" class="rh-dc-start">
        <div class="rh-dc-start-content">
          <div class="rh-dc-start-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
              <image
                :href="pngIconUrl('qr')"
                width="24"
                height="24"
                preserveAspectRatio="xMidYMid meet"
              />
            </svg>
          </div>
          <h1><AuthenticatedEmoji name="door" />Start door check-in</h1>
          <p>Start check-in to record guest arrivals.</p>
          <button
            class="rh-button rh-button-dark rh-dc-activate-btn"
            type="button"
            :disabled="!model.canManage.value"
            @click="activate"
          >
            Start door check-in
          </button>
        </div>
      </div>
      <template v-else-if="!managing">
        <header class="rh-promotion-header rh-workspace-tab-header">
          <div
            class="rh-dc-tabs rh-tabbar rh-hero-tabs rh-workspace-tabs"
            role="tablist"
            aria-label="Door check-in sections"
          >
            <button
              v-for="name in ['checkin', 'entrances']"
              :id="`rh-dc-tab-${name}`"
              :key="name"
              :ref="
                (el) => {
                  tabButtons[name] = el
                }
              "
              type="button"
              class="rh-tab"
              role="tab"
              :aria-selected="tab === name"
              :tabindex="tab === name ? 0 : -1"
              :aria-controls="`rh-dc-${name}-panel`"
              @click="changeTab(name)"
              @keydown="tabKeys"
            >
              <WorkspaceTabEmoji :name="name === 'checkin' ? 'check' : 'door'" />
              {{ name === 'checkin' ? 'Check-in' : 'Entrances' }}
            </button>
          </div>
        </header>
        <AuthenticatedPageSkeleton
          v-if="pageSkeleton"
          :variant="tab === 'entrances' ? 'entrances' : 'checkin'"
        />
        <div
          v-show="!pageSkeleton"
          v-if="tab === 'checkin'"
          id="rh-dc-checkin-panel"
          role="tabpanel"
          aria-labelledby="rh-dc-tab-checkin"
        >
          <section class="rh-module rh-dc-scan-hero" aria-labelledby="rh-dc-scan-title">
            <div class="rh-dc-checkin-status" role="status">
              <span v-if="admissionSummary"
                ><AuthenticatedEmoji name="check" />{{
                  canCheckIn ? 'Open for check-in' : 'Check-in is closed'
                }}</span
              >
              <span class="rh-dc-latest"
                ><strong>{{ latestMessage }}</strong
                ><time v-if="latest" :datetime="latest.occurred_at">{{
                  visitDate(latest.occurred_at, event.timezone)
                }}</time></span
              >
            </div>
            <div class="rh-dc-doors-header rh-dc-scan-hero-heading">
              <div>
                <h1 id="rh-dc-scan-title">
                  <AuthenticatedEmoji name="ticket" />Scan a guest ticket
                </h1>
              </div>
              <button
                class="rh-button rh-button-dark rh-dc-primary-scan"
                type="button"
                @click="openScan()"
              >
                Scan tickets
              </button>
            </div>
          </section>
          <p v-if="admissionSummary && !admissionSummary.has_entries" class="rh-note">
            {{
              canCheckIn
                ? 'Scan your first guest’s ticket to welcome them in. Your check-in activity will appear here.'
                : 'Entry is closed. You can still scan tickets to record exits at an active entrance.'
            }}
          </p>
          <div
            v-if="admissionSummary?.has_entries && totals"
            class="rh-dc-numbers"
            aria-label="Check-in totals"
          >
            <div>
              <span
                ><AuthenticatedEmoji :name="free ? 'people' : 'ticket'" />{{
                  free ? 'Registered guests' : 'Guests with tickets'
                }}</span
              ><strong>{{ totals.guests }}</strong>
            </div>
            <div>
              <span><AuthenticatedEmoji name="check" />Checked in</span
              ><strong>{{ checkedIn }}</strong>
            </div>
            <div>
              <span><AuthenticatedEmoji name="door" />Inside now</span
              ><strong>{{ insideNow }}</strong>
            </div>
            <div>
              <span><AuthenticatedEmoji name="clock" />Not arrived</span
              ><strong>{{ totals.not_arrived }}</strong>
            </div>
          </div>
          <section
            v-if="admissionSummary?.has_entries && model.context.value?.role !== 'door'"
            class="rh-module rh-v22-door-search rh-dc-activity"
            aria-labelledby="rh-dc-activity-title"
          >
            <header class="rh-dc-activity-head rh-card-heading">
              <h2 id="rh-dc-activity-title"><AuthenticatedEmoji name="people" />Guest activity</h2>
              <span role="status"
                >{{ guests.length }} of {{ model.attendeePage.value.total }} matching guests</span
              >
            </header>
            <div class="rh-filterbar rh-v22-door-filters rh-dc-filterbar">
              <label class="rh-field rh-search-field"
                ><span class="rh-sr">Search guests</span
                ><input
                  v-model="search"
                  type="search"
                  maxlength="100"
                  :placeholder="'Start of guest name or email'" /></label
              ><label class="rh-field rh-compact-select"
                ><span class="rh-sr">Filter by status</span
                ><select v-model="status">
                  <option value="all">All guests</option>
                  <option value="inside">Checked in</option>
                  <option value="left">Checked out</option>
                  <option value="not-arrived">Not arrived</option>
                </select></label
              ><label class="rh-field rh-compact-select"
                ><span class="rh-sr">Filter by ticket type</span
                ><select v-model="ticketType">
                  <option value="all">All ticket types</option>
                  <option v-for="type in ticketTypes" :key="type.id" :value="String(type.id)">
                    {{ type.name }}
                  </option>
                </select></label
              ><label class="rh-field rh-compact-select"
                ><span class="rh-sr">Filter by entrance</span
                ><select v-model="entranceFilter">
                  <option value="all">All entrances</option>
                  <template
                    ><option v-for="door in entrances" :key="door.id" :value="String(door.id)">
                      {{ door.name }}
                    </option></template
                  >
                </select></label
              >
            </div>
            <div class="rh-table-scroll">
              <table class="rh-data-table rh-v22-door-table rh-dc-table">
                <thead>
                  <tr>
                    <th>Guest</th>
                    <th>{{ free ? 'Registration' : 'Ticket' }}</th>
                    <th>Status</th>
                    <th>Last entry</th>
                    <th class="rh-th-action">Details</th>
                  </tr>
                </thead>
                <SkeletonTableRows v-if="guestsSkeleton" :columns="5" />
                <tbody v-show="!guestsSkeleton">
                  <tr v-for="guest in filteredGuests" :key="guest.id">
                    <td>
                      <strong>{{ guest.name }}</strong
                      ><small>{{ guest.email }}</small>
                    </td>
                    <td>
                      <span class="rh-dc-ticket-type">{{ guest.type }}</span
                      ><small>{{ guest.id }}</small>
                    </td>
                    <td>
                      <span
                        class="rh-v22-where"
                        :class="
                          model.inside(guest.id)
                            ? 'inside'
                            : model.everArrived(guest.id)
                              ? 'left'
                              : 'pending'
                        "
                        >{{ model.guestState(guest.id) }}</span
                      >
                    </td>
                    <td>
                      <span>{{
                        lastEntry(guest.id)
                          ? stamp(lastEntry(guest.id).at)
                          : model.everArrived(guest.id)
                            ? 'View check-in history'
                            : 'Not arrived'
                      }}</span>
                    </td>
                    <td>
                      <a
                        class="rh-v22-action-btn rh-dc-view"
                        :href="href(guestQuery(guest))"
                        @click.prevent="viewGuest(guest)"
                        >View</a
                      >
                    </td>
                  </tr>
                  <tr v-if="!filteredGuests.length && !model.error.value">
                    <td colspan="5" class="rh-dc-empty-records">
                      {{
                        search ||
                        ticketType !== 'all' ||
                        status !== 'all' ||
                        entranceFilter !== 'all'
                          ? 'No guests match your filters.'
                          : 'No guests to show on this page.'
                      }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <nav
              v-if="model.context.value?.role !== 'door'"
              class="rh-form-actions"
              aria-label="Door guest pages"
            >
              <button
                class="rh-button rh-button-outline"
                :disabled="model.attendeePage.value.current_page <= 1"
                @click="
                  model.loadAttendees(guestFilters(model.attendeePage.value.current_page - 1))
                "
              >
                Previous</button
              ><span
                >Page {{ model.attendeePage.value.current_page }} of
                {{ model.attendeePage.value.last_page }}</span
              ><button
                class="rh-button rh-button-outline"
                :disabled="
                  model.attendeePage.value.current_page >= model.attendeePage.value.last_page
                "
                @click="
                  model.loadAttendees(guestFilters(model.attendeePage.value.current_page + 1))
                "
              >
                Next
              </button>
            </nav>
          </section>
          <details v-if="admissionSummary?.has_entries" class="rh-dc-movements">
            <summary>Entries and exits <span>View history</span></summary>
            <section class="rh-module rh-v22-movements">
              <div class="rh-module-title rh-card-heading">
                <h2><AuthenticatedEmoji name="door" />Entries and exits</h2>
              </div>
              <p class="rh-note">Day and time filters apply to this history page.</p>
              <div class="rh-v22-movement-filters">
                <label class="rh-field"><span>Day</span><input v-model="day" type="date" /></label
                ><label class="rh-field"
                  ><span>Time (within this hour)</span><input v-model="time" type="time" /></label
                ><button class="rh-v22-action-btn" type="button" @click="clearMovementFilters">
                  Clear
                </button>
              </div>
              <AuthenticatedPageSkeleton v-if="movementSkeleton" variant="guest-history" compact />
              <div v-show="!movementSkeleton" class="rh-v22-movement-list">
                <div
                  v-for="(visit, index) in filteredMovements"
                  :key="visit.at + visit.id + index"
                  class="rh-dc-movement-row"
                >
                  <strong>{{ guests.find((g) => g.id === visit.id)?.name }}</strong
                  ><span
                    >{{ visit.kind === 'in' ? 'Entered' : 'Left' }} · {{ visit.entrance }} ·
                    {{ stamp(visit.at) }}</span
                  >
                </div>
                <p v-if="!filteredMovements.length" class="rh-note">
                  No entries or exits match these filters.
                </p>
              </div>
              <nav class="rh-form-actions" aria-label="Movement pages">
                <button
                  class="rh-button rh-button-outline"
                  :disabled="model.historyPage.value.current_page <= 1"
                  @click="model.loadHistory({ page: model.historyPage.value.current_page - 1 })"
                >
                  Previous</button
                ><span
                  >Page {{ model.historyPage.value.current_page }} of
                  {{ model.historyPage.value.last_page }}</span
                ><button
                  class="rh-button rh-button-outline"
                  :disabled="
                    model.historyPage.value.current_page >= model.historyPage.value.last_page
                  "
                  @click="model.loadHistory({ page: model.historyPage.value.current_page + 1 })"
                >
                  Next
                </button>
              </nav>
            </section>
          </details>
        </div>
        <div
          v-else
          v-show="!pageSkeleton"
          id="rh-dc-entrances-panel"
          role="tabpanel"
          aria-labelledby="rh-dc-tab-entrances"
        >
          <section class="rh-dc-doors-section" aria-labelledby="rh-dc-doors-heading">
            <div class="rh-dc-doors-header rh-card-heading rh-card-heading--plain">
              <div>
                <h2 id="rh-dc-doors-heading"><AuthenticatedEmoji name="door" />Your entrances</h2>
                <p>Add entrances and keep track of where your guests check in.</p>
              </div>
              <button
                class="rh-button rh-button-dark"
                type="button"
                :disabled="!model.canManage.value"
                @click="go({ entrance: 'new' })"
              >
                Add entrance
              </button>
            </div>
            <section v-if="model.canManage.value" class="rh-module rh-dc-staff-access">
              <div class="rh-card-heading rh-card-heading--stacked rh-card-heading--inset">
                <h3><AuthenticatedEmoji name="people" />Staff access</h3>
              </div>
              <AuthenticatedPageSkeleton v-if="staffSkeleton" variant="staff" compact />
              <template v-if="staff"
                ><div
                  v-show="!staffSkeleton"
                  v-for="member in staff.data"
                  :key="member.id"
                  class="rh-form-actions"
                >
                  <span
                    >Staff account {{ member.user_id }} - {{ member.role }} -
                    {{ member.active ? 'Active' : 'Revoked' }}</span
                  ><button
                    v-if="member.active"
                    class="rh-row-button"
                    :disabled="staffBusy"
                    @click="revokeStaff(member.id)"
                    :aria-busy="staffBusy"
                  >
                    Revoke access
                  </button>
                </div>
                <nav class="rh-form-actions" aria-label="Staff pages">
                  <button
                    class="rh-row-button"
                    :disabled="staffBusy || staff.meta.current_page <= 1"
                    @click="loadStaff(staff.meta.current_page - 1)"
                    :aria-busy="staffBusy"
                  >
                    Previous</button
                  ><span>Page {{ staff.meta.current_page }} of {{ staff.meta.last_page }}</span
                  ><button
                    class="rh-row-button"
                    :disabled="staffBusy || staff.meta.current_page >= staff.meta.last_page"
                    @click="loadStaff(staff.meta.current_page + 1)"
                  >
                    Next
                  </button>
                </nav>
                <div
                  v-show="!staffSkeleton"
                  v-for="invitation in staff.invitations"
                  :key="`invite-${invitation.id}`"
                  class="rh-form-actions"
                >
                  <span
                    >{{ invitation.email }} -
                    {{
                      invitation.accepted_at
                        ? 'Accepted'
                        : invitation.revoked_at
                          ? 'Revoked'
                          : 'Invitation pending'
                    }}</span
                  ><button
                    v-if="!invitation.accepted_at && !invitation.revoked_at"
                    class="rh-row-button"
                    :disabled="staffBusy"
                    @click="revokeStaff(invitation.id, true)"
                    :aria-busy="staffBusy"
                  >
                    Revoke invitation
                  </button>
                </div></template
              >
            </section>
            <div class="rh-dc-door-list">
              <article v-for="door in entrances" :key="door.id" class="rh-dc-entrance-card">
                <div class="rh-dc-entrance-leading">
                  <span class="rh-dc-entrance-graphic" aria-hidden="true"
                    ><svg
                      viewBox="0 0 24 24"
                      width="19"
                      height="19"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.6"
                    >
                      <image
                        :href="pngIconUrl('door')"
                        width="24"
                        height="24"
                        preserveAspectRatio="xMidYMid meet"
                      /></svg
                  ></span>
                  <div class="rh-dc-entrance-info">
                    <h3><AuthenticatedEmoji name="door" />{{ door.name }}</h3>
                    <span
                      >{{ entranceCount(door) }}
                      {{
                        false
                          ? entranceCount(door) === 1
                            ? 'guest'
                            : 'guests'
                          : 'admissions on this history page'
                      }}
                    </span>
                  </div>
                </div>
                <div class="rh-dc-door-contact">
                  <span>Check-in staff</span
                  ><strong>{{
                    true
                      ? 'Manage access in the staff section'
                      : door.contacts.length
                        ? door.contacts[0].name +
                          (door.contacts.length > 1 ? ` +${door.contacts.length - 1} more` : '')
                        : 'No staff added'
                  }}</strong
                  ><small v-if="door.contacts.length">{{ door.contacts.length }} assigned</small>
                </div>
                <div class="rh-dc-entrance-actions">
                  <button
                    class="rh-button rh-button-outline rh-dc-print-list"
                    type="button"
                    @click="printEntrance(door)"
                  >
                    Print QR code</button
                  ><a
                    class="rh-button rh-button-outline rh-dc-door-manage"
                    :href="href({ entrance: String(door.id) })"
                    @click.prevent="go({ entrance: String(door.id) })"
                    >Manage</a
                  >
                </div>
              </article>
            </div>
          </section>
        </div>
      </template>
      <section
        v-else
        id="rh-dc-manage-page"
        class="rh-dc-manage-page"
        aria-label="Entrance settings"
      >
        <div class="rh-dc-manage-nav">
          <a :href="href({ tab: 'entrances' })" @click.prevent="go({ tab: 'entrances' })"
            >All entrances</a
          >
        </div>
        <template v-if="managed || adding"
          ><header class="rh-dc-manage-header">
            <div>
              <h1 ref="entranceHeading" tabindex="-1">
                <AuthenticatedEmoji name="door" />{{ managed?.name || 'Add an entrance' }}
              </h1>
              <p>
                {{
                  managed
                    ? 'Update your entrance details or print its QR code.'
                    : 'Give your entrance a name and add a contact if you have one.'
                }}
              </p>
            </div>
            <button
              v-if="managed"
              class="rh-button rh-button-dark"
              type="button"
              @click="openScan(managed.id)"
            >
              Scan tickets at this entrance
            </button>
          </header>
          <div class="rh-dc-manage-layout">
            <form class="rh-dc-entrance-form rh-dc-contact-form" @submit.prevent="saveEntrance">
              <section class="rh-module rh-dc-manage-module">
                <div class="rh-card-heading rh-card-heading--stacked rh-card-heading--inset">
                  <h2><AuthenticatedEmoji name="door" />Entrance details</h2>
                </div>
                <label class="rh-field"
                  ><span>Entrance name</span
                  ><input
                    v-model="entranceForm.name"
                    maxlength="100"
                    :disabled="!model.canManage.value"
                    required
                    placeholder="e.g. Main entrance"
                /></label>
                <template
                  ><label class="rh-field"
                    ><span>Entrance active</span
                    ><input
                      v-model="entranceForm.active"
                      type="checkbox"
                      :disabled="!model.canManage.value" /></label
                  ><label class="rh-field"
                    ><span>Opens at (UTC, optional)</span
                    ><input v-model="entranceForm.opens_at" type="datetime-local" /></label
                  ><label class="rh-field"
                    ><span>Closes at (UTC, optional)</span
                    ><input v-model="entranceForm.closes_at" type="datetime-local" /></label
                ></template>
                <div
                  class="rh-card-heading rh-card-heading--plain rh-card-heading--stacked rh-card-heading--subsection"
                >
                  <h2><AuthenticatedEmoji name="door" />Who will be at this entrance?</h2>
                  <p>
                    Invite staff by email. Names and phone numbers are not saved by the invitation
                    service.
                  </p>
                </div>
                <fieldset
                  v-for="(staff, i) in entranceForm.contacts"
                  :key="i"
                  class="rh-dc-staff-person"
                >
                  <legend>Staff member {{ i + 1 }}</legend>
                  <button
                    class="rh-dc-remove-staff"
                    type="button"
                    :aria-label="`Remove staff member ${i + 1}`"
                    @click="entranceForm.contacts.splice(i, 1)"
                  >
                    Remove</button
                  ><label
                    >Full name<input
                      v-model="staff.name"
                      autocomplete="name"
                      maxlength="80"
                      :required="false" /></label
                  ><label
                    >Email address<input
                      v-model="staff.email"
                      type="email"
                      maxlength="255"
                      required /></label
                  ><label
                    >Phone number (optional)<input v-model="staff.phone" type="tel" maxlength="30"
                  /></label>
                </fieldset>
                <p v-if="!entranceForm.contacts.length" class="rh-dc-staff-empty">
                  No staff added yet. You can add them later.
                </p>
                <button
                  class="rh-button rh-button-outline"
                  type="button"
                  @click="entranceForm.contacts.push({ name: '', email: '', phone: '' })"
                >
                  Add staff member
                </button>
                <p v-if="formError" class="rh-dc-edit-error" role="alert">{{ formError }}</p>
                <p v-if="formFeedback" role="status">{{ formFeedback }}</p>
                <div class="rh-dc-contact-actions">
                  <button class="rh-button rh-button-dark" type="submit">
                    {{ managed ? 'Save changes' : 'Create entrance' }}</button
                  ><button
                    class="rh-button rh-button-outline"
                    type="button"
                    @click="go({ tab: 'entrances' })"
                  >
                    Cancel
                  </button>
                </div>
              </section>
            </form>
            <aside class="rh-dc-qr-card">
              <div class="rh-card-heading rh-card-heading--plain rh-card-heading--stacked">
                <h2><AuthenticatedEmoji name="qr" />Your entrance QR code</h2>
                <p>
                  {{
                    managed
                      ? 'Print this code and place it at your entrance.'
                      : 'Create your entrance to get its QR code.'
                  }}
                </p>
              </div>
              <QrcodeVue v-if="managed" :value="qrValue(managed)" :size="180" level="M" /><button
                v-if="managed"
                class="rh-button rh-button-outline"
                type="button"
                @click="printEntrance(managed)"
              >
                Print QR code
              </button>
              <p v-if="managed" class="rh-note">
                This code opens entrance check-in. Staff need event access to check guests in.
              </p>
            </aside>
          </div>
          <section v-if="managed" class="rh-module rh-dc-manage-module rh-dc-entrance-entries">
            <div class="rh-card-heading rh-card-heading--stacked rh-card-heading--inset">
              <h2><AuthenticatedEmoji name="people" />Guests checked in here</h2>
              <p>{{ entriesAt(managed).length }} recorded entries</p>
            </div>
            <div class="rh-table-scroll">
              <table class="rh-data-table rh-dc-table">
                <thead>
                  <tr>
                    <th>Guest</th>
                    <th>{{ free ? 'Registration' : 'Ticket' }}</th>
                    <th>Entry time</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(visit, i) in entriesAt(managed)" :key="visit.at + i">
                    <td>
                      <strong>{{ guests.find((g) => g.id === visit.id)?.name }}</strong
                      ><small>{{ guests.find((g) => g.id === visit.id)?.email }}</small>
                    </td>
                    <td>{{ visit.id }}</td>
                    <td>{{ stamp(visit.at) }}</td>
                    <td>
                      <a
                        v-if="guests.find((g) => g.id === visit.id)"
                        class="rh-v22-action-btn rh-dc-view"
                        :href="href(guestQuery(guests.find((g) => g.id === visit.id)))"
                        @click.prevent="viewGuest(guests.find((g) => g.id === visit.id))"
                        >View</a
                      >
                    </td>
                  </tr>
                  <tr v-if="!entriesAt(managed).length">
                    <td colspan="4" class="rh-dc-empty-records">
                      Guest check-ins at this entrance will appear here.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
          <button
            v-if="managed && model.canManage.value"
            class="rh-dc-manage-remove"
            type="button"
            @click="deleteDialog.showModal()"
          >
            Deactivate entrance
          </button></template
        >
        <div v-else class="rh-module rh-module rh-dc-manage-module">
          <h1><AuthenticatedEmoji name="door" />This entrance isn’t available</h1>
          <p>Go back to your entrances to choose another one.</p>
        </div>
      </section>
    </section>
    <dialog
      ref="scanDialog"
      class="rh-v22-dialog rh-dc-scan-dialog"
      aria-labelledby="door-scan-title"
      @close="origin?.focus?.()"
    >
      <div class="rh-v22-dialog-head">
        <h2 id="door-scan-title"><AuthenticatedEmoji name="qr" />Scan a guest’s ticket</h2>
        <button
          class="rh33-close"
          type="button"
          aria-label="Close scanner"
          @click="scanDialog.close()"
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
      <p class="rh-dc-camera-note">
        Point your camera at a ticket QR code, or enter the ticket code below.
      </p>
      <button class="rh-button rh-button-outline" type="button" @click="openCamera">
        Use camera
      </button>
      <form @submit.prevent="findTicket()">
        <label class="rh-field"
          ><span>Admission direction</span
          ><select v-model="scanDirection">
            <option value="in">Entry</option>
            <option value="out">Exit (including revoked tickets)</option>
          </select></label
        >
        <label class="rh-field"
          ><span>Ticket code</span
          ><input
            ref="scanInput"
            v-model="scanCode"
            autocomplete="off"
            required
            :placeholder="'Paste the admission code from the ticket'" /></label
        ><label class="rh-field"
          ><span>Entrance</span
          ><select v-model="currentEntrance">
            <option
              v-for="door in entrances"
              :key="door.id"
              :value="door.id"
              :disabled="!door.active"
            >
              {{ door.name }}
            </option>
          </select></label
        >
        <div class="rh-v22-dialog-buttons">
          <button
            class="rh-button rh-button-dark"
            :disabled="lookupBusy || model.busy.value"
            type="submit"
            :aria-busy="lookupBusy || model.busy.value"
          >
            Find ticket</button
          ><button class="rh-button rh-button-outline" type="button" @click="scanDialog.close()">
            Cancel
          </button>
        </div>
      </form>
      <p v-if="scanError" class="rh-dc-scan-feedback" role="alert">{{ scanError }}</p>
      <AuthenticatedPageSkeleton v-if="scanSkeleton" variant="guest" compact />
      <div v-if="scanGuest" v-show="!scanSkeleton" class="rh-dc-ticket-preview">
        <div class="rh-dc-ticket-ident">
          <span class="rh-dc-ticket-label">{{ free ? 'Registration found' : 'Ticket found' }}</span
          ><strong>{{ scanGuest.name }}</strong
          ><span>{{ scanGuest.email }}</span>
        </div>
        <div class="rh-dc-ticket-sub">
          <span>{{ scanGuest.type }} · {{ scanGuest.id }}</span
          ><strong>{{
            false
              ? model.guestState(scanGuest.id)
              : `${scanGuest.inside_count} of ${scanGuest.admit_count} inside`
          }}</strong>
        </div>

        <label class="rh-field"
          ><span>Number of admissions</span
          ><input v-model.number="scanCount" type="number" min="1" :max="scanGuest.admit_count"
        /></label>
        <p>
          {{ scanGuest.remaining_first_entries }} guests can still enter for the first time. Each
          entry and exit is checked before it is saved.
        </p>
        <div class="rh-dc-ticket-actions">
          <button
            v-if="scanDirection === 'in'"
            class="rh-button rh-button-dark"
            type="button"
            :disabled="model.busy.value || !selectedEntranceCanCheckIn"
            @click="record(scanGuest, 'in')"
            :aria-busy="model.busy.value"
          >
            Check in guest</button
          ><button
            class="rh-button rh-button-outline"
            :disabled="model.busy.value"
            type="button"
            @click="record(scanGuest, 'out')"
            :aria-busy="model.busy.value"
          >
            Record exit
          </button>
        </div>
      </div>
    </dialog>
    <dialog ref="deleteDialog" class="workspace-dialog" aria-labelledby="door-remove-title">
      <h2 id="door-remove-title">
        <AuthenticatedEmoji name="door" />Deactivate {{ managed?.name }}?
      </h2>
      <p>Entrances with recorded activity are kept in your event history.</p>
      <div class="rh-form-actions">
        <button class="rh-button rh-button-outline" type="button" @click="deleteDialog.close()">
          Cancel</button
        ><button class="rh-button rh-button-dark" type="button" @click="removeEntrance">
          Deactivate entrance
        </button>
      </div>
    </dialog>
    <WorkspaceSupport
      ref="camera"
      :event="event"
      :guests="guests"
      :false="false"
      @scan="cameraFound"
    />
    <Teleport v-if="printDoor" to=".event-workspace"
      ><div class="rh-dc-print-sheet">
        <div class="rh-dc-print-brand">Rush Hour Tickets</div>
        <p>{{ event.title }}</p>
        <h1><AuthenticatedEmoji name="door" />{{ printDoor.name }}</h1>
        <QrcodeVue :value="qrValue(printDoor)" :size="240" level="M" />
        <p>Entrance QR code</p>
        <small>Preview entrance access. Staff access isn’t available yet.</small
        ><button
          class="rh-button rh-button-outline workspace-no-print"
          type="button"
          @click="printDoor = null"
        >
          Close print preview
        </button>
      </div></Teleport
    >
  </div>
</template>
