<script setup>
import AuthenticatedPageSkeleton from '@/components/AuthenticatedPageSkeleton.vue'
import WorkspacePromotionSkeleton from './WorkspacePromotionSkeleton.vue'
import { usePageLoading } from '@/composables/usePageLoading'
import { workspaceSkeletonVariant } from './workspaceSkeleton'
import { pngIconUrl } from '@/constants/pngIcons'
import { isDiscountWorkspace, discountDestination } from './discountRoutes'
import { bookingHeader } from './bookingNavigation'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { createOverviewNavigator } from './overviewNavigation'
import designTokens from '@/design-system/tokens.json'
import { useRoute } from 'vue-router'
import { useSlidingWorkspaceTabs } from '@/composables/useSlidingWorkspaceTabs'
import { usePinnedWorkspaceTabs } from '@/composables/usePinnedWorkspaceTabs'
import { useAuthStore } from '@/stores/auth'
import WorkspaceIcons from './WorkspaceIcons.vue'
import WorkspaceOverview from './WorkspaceOverview.vue'
import WorkspaceEditor from './WorkspaceEditor.vue'
import WorkspaceViews from './WorkspaceViews.vue'
import WorkspaceEarnings from './WorkspaceEarnings.vue'
import WorkspaceNotifications from './WorkspaceNotifications.vue'
import WorkspaceEventPreview from './WorkspaceEventPreview.vue'
import WorkspaceEvents from './WorkspaceEvents.vue'
import { overviewStage, eventTiming } from './overviewModel'
import { isStaticMode } from '@/demo/mode'
import { createOverviewScenario, overviewScenarios } from '@/demo/overviewScenarios'
import { useWorkspacePrivacy } from '@/composables/useWorkspacePrivacy'

const props = defineProps({
  view: String,
  event: Object,
  overview: Object,
  events: Array,
  loading: Boolean,
  error: String,
})
const emit = defineEmits([
  'navigate',
  'select-event',
  'retry',
  'public',
  'edit',
  'back',
  'create',
  'notify',
  'refresh',
])
const auth = useAuthStore()
const route = useRoute()
const overviewContext = ref(null)
const eventClock = ref(Date.now())
const previewState = ref('current')
const staticOverview = computed(() =>
  isStaticMode() && props.overview && props.view === 'overview'
    ? createOverviewScenario(props.overview, previewState.value)
    : null,
)
const displayedOverview = computed(() => staticOverview.value?.overview || props.overview)
function selectPreviewState(event) {
  if (!isStaticMode() || !overviewScenarios.some((state) => state.value === event.target.value))
    return
  overviewNavigator.cancel()
  overviewContext.value = null
  previewState.value = event.target.value
}
watch(
  () => props.event?.id,
  () => {
    overviewContext.value = null
    previewState.value = 'current'
  },
)
const accountWorkspace = computed(() => props.view === 'events' || !props.event)
const attendeeMode = computed(() =>
  props.event && props.overview
    ? props.overview.event?.ticket_mode || 'paid'
    : props.event?.ticket_mode || 'paid',
)
watch(
  () => [attendeeMode.value, props.view],
  () => {
    if (attendeeMode.value === 'free' && ['payout', 'promo'].includes(props.view))
      emit('navigate', 'attendees')
  },
)
const { amountsHidden } = useWorkspacePrivacy()
const mobileOpen = ref(false),
  notifications = ref(false)
const notificationPanel = ref(null)
const mobileToggle = ref(null)
const mobileNavigation = ref(null)
let previousOverflow
let desktopMedia
function backFromMobileNavigation() {
  closeMobileNavigation()
  emit('back')
}
function closeMobileNavigation() {
  mobileOpen.value = false
}
function mobileNavigationKeys(event) {
  if (!mobileOpen.value) return
  if (event.key === 'Escape') {
    event.preventDefault()
    closeMobileNavigation()
  } else if (event.key === 'Tab') {
    const controls = [
      mobileToggle.value,
      ...mobileNavigation.value.querySelectorAll('button, a[href]'),
    ].filter(Boolean)
    const index = controls.indexOf(document.activeElement)
    if ((event.shiftKey && index <= 0) || (!event.shiftKey && index === controls.length - 1)) {
      event.preventDefault()
      controls[event.shiftKey ? controls.length - 1 : 0]?.focus()
    }
  }
}
watch(mobileOpen, async (open) => {
  if (open) {
    previousOverflow = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
    await nextTick()
    if (mobileOpen.value)
      (
        mobileNavigation.value?.querySelector('[aria-current="page"]') ||
        mobileNavigation.value?.querySelector('button')
      )?.focus()
  } else {
    if (previousOverflow !== undefined) document.documentElement.style.overflow = previousOverflow
    previousOverflow = undefined
    await nextTick()
    mobileToggle.value?.focus()
  }
})
watch(() => route.fullPath, closeMobileNavigation)
onMounted(() => {
  desktopMedia = window.matchMedia('(min-width: 761px)')
  desktopMedia.addEventListener('change', closeMobileNavigation)
})
onBeforeUnmount(() => {
  desktopMedia?.removeEventListener('change', closeMobileNavigation)
  if (previousOverflow !== undefined) document.documentElement.style.overflow = previousOverflow
})
const stage = computed(() =>
  overviewStage(displayedOverview.value?.event || props.event, new Date(eventClock.value)),
)
const activeView = computed(() =>
  props.view === 'purchase'
    ? 'attendees'
    : props.view === 'promo'
      ? 'share'
      : props.view === 'event-page'
        ? 'overview'
        : props.view === 'edit'
          ? 'settings'
          : props.view,
)
function navigateMobile(key) {
  if (key === 'create') emit('create')
  else emit('navigate', key)
  mobileOpen.value = false
}
const displayName = computed(
  () =>
    auth.user?.name ||
    [auth.user?.first_name, auth.user?.last_name].filter(Boolean).join(' ') ||
    'Event organiser',
)
const initials = computed(() =>
  displayName.value
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => n[0])
    .join('')
    .toUpperCase(),
)
const groups = [
  {
    name: 'Main',
    items: [
      { key: 'overview', label: 'Overview', icon: 'nav-overview' },
      { key: 'attendees', label: 'Attendees', icon: 'nav-attendees' },
    ],
  },
  {
    name: 'Grow sales',
    items: [
      { key: 'share', label: 'Promotions & discounts', icon: 'nav-promote' },
      { key: 'email', label: 'Message attendees', icon: 'nav-messages' },
    ],
  },
  { name: 'Event day', items: [{ key: 'checkin', label: 'Door check-in', icon: 'nav-checkin' }] },
  { name: 'Money', items: [{ key: 'payout', label: 'My earnings', icon: 'nav-earnings' }] },
  { name: 'Manage', items: [{ key: 'settings', label: 'Settings', icon: 'nav-settings' }] },
]
const visibleGroups = computed(() =>
  (accountWorkspace.value ? [] : groups)
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) => attendeeMode.value !== 'free' || !['payout', 'promo'].includes(item.key),
      ),
    }))
    .filter((group) => group.items.length),
)
const discountWorkspace = computed(() => isDiscountWorkspace(props.view, route.query))
const bookingNavigation = computed(() =>
  props.view === 'purchase'
    ? null
    : bookingHeader(props.view, route.query, attendeeMode.value === 'free'),
)
const title = computed(() =>
  accountWorkspace.value
    ? 'Dashboard'
    : bookingNavigation.value
      ? bookingNavigation.value.title
      : discountWorkspace.value && route.query.screen === 'create-discount'
        ? 'Create discount code'
        : discountWorkspace.value && route.query.screen === 'edit-discount'
          ? 'Edit discount code'
          : discountWorkspace.value
            ? 'Discounts'
            : props.view === 'edit'
              ? 'Edit event'
              : props.view === 'event-page'
                ? 'Event preview'
                : props.view === 'events'
                  ? 'Dashboard'
                  : groups.flatMap((g) => g.items).find((i) => i.key === activeView.value)?.label ||
                    'Overview',
)
const page = computed(() =>
  accountWorkspace.value
    ? 'events'
    : discountWorkspace.value && ['create-discount', 'edit-discount'].includes(route.query.screen)
      ? 'discount-form'
      : discountWorkspace.value && route.query.screen === 'discount'
        ? 'discount-detail'
        : discountWorkspace.value
          ? 'discounts'
          : { share: 'promote', promo: 'discounts', email: 'messages', payout: 'earnings' }[
              props.view
            ] || props.view,
)
const skeletonVariant = computed(() => workspaceSkeletonVariant(page.value, route.query))
const pageSkeleton = usePageLoading({
  pending: () => props.loading,
  key: () =>
    [
      props.view === 'purchase' ? 'attendees' : props.view,
      route.query.tab,
      props.event?.id,
      route.query.screen,
      ['attendees', 'purchase'].includes(props.view) ? undefined : route.query.order,
      route.query.guest,
      route.query.history,
      route.query.entrance,
      route.query.doorGuest,
      route.query.code,
      route.query.tier,
      route.query.source,
      route.query.channel,
      route.query.period,
      route.query.discountPage,
      route.query.attendeePage,
    ].join(':'),
})
// Ready tabbed shells stay mounted while their own body requests load.
const showPageSkeleton = computed(
  () =>
    pageSkeleton.value &&
    !(
      props.overview &&
      !props.loading &&
      [
        'promote',
        'discounts',
        'attendees',
        'purchase',
        'checkin',
        'earnings',
        'settings',
        'edit',
      ].includes(page.value)
    ),
)
const workspaceRoot = ref(null)
useSlidingWorkspaceTabs(workspaceRoot)
usePinnedWorkspaceTabs(workspaceRoot)
const navigationGuide = ref(null)
let expectedOverviewRoute
let overviewJourneyOrigin
function matchesOverviewDestination(destination) {
  const entries = Object.entries(destination).filter(
    ([key, value]) => key !== 'view' && value != null,
  )
  return (
    props.view === destination.view &&
    Object.keys(route.query).length ===
      entries.length + (destination.view === 'overview' ? 0 : 1) &&
    entries.every(([key, value]) => String(route.query[key]) === String(value))
  )
}
const overviewNavigator = createOverviewNavigator({
  navigate(destination, { replace = false } = {}) {
    expectedOverviewRoute = destination
    emit('navigate', { ...destination, replace })
  },
  show(step) {
    navigationGuide.value = step
    if (!step) expectedOverviewRoute = null
  },
  reducedMotion: () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  pause: (signal) =>
    new Promise((resolve) => {
      const finish = () => {
        clearTimeout(timer)
        signal.removeEventListener('abort', finish)
        resolve()
      }
      const timer = setTimeout(finish, Number.parseFloat(designTokens.motion.reveal))
      signal.addEventListener('abort', finish, { once: true })
    }),
  ready: async (destination, signal) => {
    await nextTick()
    if (signal.aborted) return
    await new Promise((resolve) => {
      const reachedDestination = () =>
        matchesOverviewDestination(destination) && !pageSkeleton.value && !props.loading
      let stop
      const finish = () => {
        stop?.()
        clearTimeout(timer)
        signal.removeEventListener('abort', finish)
        resolve()
      }
      const timer = setTimeout(() => {
        overviewNavigator.cancel()
        finish()
      }, 10000)
      signal.addEventListener('abort', finish, { once: true })
      stop = watch(
        () => [props.view, route.query.tab, route.query.screen, pageSkeleton.value, props.error],
        () => {
          if (props.error) {
            overviewNavigator.cancel()
            finish()
            return
          }
          if (reachedDestination()) finish()
        },
        { flush: 'post' },
      )
      if (reachedDestination()) finish()
    })
  },
})
function navigateOverview(destination) {
  overviewJourneyOrigin = route.fullPath
  void overviewNavigator.go(destination).catch(() => {
    emit('notify', "We couldn't open that page. Please try the link again.")
  })
}
watch(
  () => [props.event?.id, route.fullPath],
  (value, old) => {
    if (!navigationGuide.value) return
    const expected = expectedOverviewRoute
    if (
      value[0] !== old[0] ||
      (expected ? !matchesOverviewDestination(expected) : route.fullPath !== overviewJourneyOrigin)
    )
      overviewNavigator.cancel()
  },
  { flush: 'post' },
)
onBeforeUnmount(overviewNavigator.cancel)
const phase = computed(
  () => eventTiming(displayedOverview.value?.event || props.event, eventClock.value).label,
)
</script>
<template>
  <div
    ref="workspaceRoot"
    class="event-workspace"
    :class="{ 'amounts-hidden': amountsHidden }"
    :data-rh-page="page"
    @keydown="mobileNavigationKeys"
    :data-navigation-cue="navigationGuide?.cue"
    @pointerdown.capture="overviewNavigator.cancel()"
    @click.capture="overviewNavigator.cancel()"
    @keydown.capture="overviewNavigator.cancel()"
    :data-rh-overview-stage="stage"
    :data-rh-attendee-event-type="attendeeMode"
    :data-rh-history-view="view === 'checkin' && Boolean(route.query.history)"
  >
    <WorkspaceNotifications
      v-if="!accountWorkspace && overview"
      ref="notificationPanel"
      :key="event?.id"
      :event="overview?.event || event"
      :overview="overview"
      :page="page"
      :event-type="attendeeMode"
      @navigate="$emit('navigate', $event)"
      @open-change="notifications = $event"
    />
    <WorkspaceIcons />
    <aside class="side rh-app-side" aria-label="Event sidebar">
      <div class="workspace-sidebar-header">
        <a
          href="#"
          class="rh-side-brand"
          aria-label="Rush Hour Tickets workspace"
          @click.prevent="$emit('back')"
          ><span class="rh-side-mark" aria-hidden="true">rh</span
          ><span class="rh-wordmark rh-side-wordmark"
            ><span class="rh-wordmark-name">Rush Hour</span
            ><span class="rh-wordmark-tickets">Tickets</span></span
          ></a
        >
        <div v-if="!accountWorkspace" class="rh-side-current-event">
          <span
            class="rh-event-thumb mini-cover"
            :style="
              event?.cover_image
                ? { backgroundImage: `url(${JSON.stringify(event.cover_image)})` }
                : { backgroundImage: 'none' }
            "
            aria-hidden="true"
          />
          <div class="rh-current-copy">
            <strong>{{ event?.title || 'Your event' }}</strong
            ><span v-if="event?.phase !== 'ended'">{{ phase }}</span>
          </div>
        </div>
      </div>
      <div class="workspace-sidebar-scroll">
        <nav class="rh29-workspace-nav" aria-label="Workspace navigation">
          <span class="rh29-side-label">Workspace</span
          ><button class="rh29-workspace-link rh29-workspace-link-active" @click="$emit('back')">
            Dashboard</button
          ><button data-publish-events class="rh29-workspace-link" @click="$emit('back')">
            My events</button
          ><button class="rh29-workspace-link" @click="$emit('create')">Create event</button>
        </nav>
        <nav v-if="!accountWorkspace" class="rh-back-nav" aria-label="Your events">
          <a class="rh-my-events" href="#" @click.prevent="$emit('back')"
            ><svg class="rh-side-icon" viewBox="0 0 24 24" aria-hidden="true">
              <image
                :href="pngIconUrl('back')"
                width="24"
                height="24"
                preserveAspectRatio="xMidYMid meet"
              /></svg
            ><span>My events</span></a
          >
        </nav>
        <label v-if="!accountWorkspace && events?.length > 1" class="workspace-event-picker"
          ><span class="rh-sr">Change event</span
          ><select :value="event?.id" @change="$emit('select-event', Number($event.target.value))">
            <option v-for="item in events" :key="item.id" :value="item.id">{{ item.title }}</option>
          </select></label
        >
        <nav
          v-if="!accountWorkspace"
          class="rh-side-links"
          aria-label="Event management navigation"
        >
          <div v-for="group in visibleGroups" :key="group.name" class="rh-menu-group">
            <div class="rh-menu-title">{{ group.name }}</div>
            <a
              v-for="item in group.items"
              :key="item.key"
              :data-overview-nav="item.key"
              class="side-link rh-side-link"
              :href="`${route.path}?view=${item.key}`"
              :class="{ selected: activeView === item.key }"
              :aria-current="activeView === item.key ? 'page' : undefined"
              @click.prevent="$emit('navigate', item.key)"
            >
              <svg class="rh-side-icon" aria-hidden="true"><use :href="`#ico-${item.icon}`" /></svg
              ><span>{{ item.label }}</span>
            </a>
          </div>
        </nav>
        <div class="rh29-side-footer">
          <span class="rh29-avatar">{{ initials }}</span
          ><span
            ><strong>Organiser dashboard</strong
            ><small
              ><span class="rh-wordmark"
                ><span class="rh-wordmark-name">Rush Hour</span
                ><span class="rh-wordmark-tickets">Tickets</span></span
              ></small
            ></span
          >
        </div>
      </div>
    </aside>
    <div id="top" class="main">
      <header
        class="topbar"
        :class="{ 'topbar--state-preview': isStaticMode() && view === 'overview' }"
      >
        <div class="main-inner">
          <button
            v-if="bookingNavigation || ['discount-form', 'discount-detail'].includes(page)"
            class="small-circle workspace-discount-back"
            type="button"
            :aria-label="bookingNavigation?.backLabel || 'Back to Discounts'"
            @click="
              $emit(
                'navigate',
                bookingNavigation?.destination ||
                  discountDestination({ view: 'promo' }, view === 'share'),
              )
            "
          >
            <svg
              class="workspace-back-arrow"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="m14 6-6 6 6 6M8 12h12" />
            </svg>
          </button>
          <strong
            id="rh35-header-title"
            class="rh35-header-title"
            aria-live="polite"
            :role="page === 'discount-form' ? 'heading' : undefined"
            :aria-level="page === 'discount-form' ? 1 : undefined"
            >{{ title }}</strong
          >
          <div class="mobile-head">
            <span class="brand-square">rh<br />tk</span
            ><span class="rh-wordmark brand-name"
              ><span class="rh-wordmark-name">Rush Hour</span
              ><span class="rh-wordmark-tickets">Tickets</span></span
            >
          </div>
          <div class="top-actions">
            <label
              v-if="isStaticMode() && view === 'overview' && overview"
              class="overview-state-preview"
            >
              <span class="overview-state-preview-label">Test state</span>
              <select
                class="rh-input"
                :value="previewState"
                aria-label="Overview test state"
                @change="selectPreviewState"
              >
                <option v-for="state in overviewScenarios" :key="state.value" :value="state.value">
                  {{ state.label }}
                </option>
              </select>
            </label>
            <button
              v-if="!accountWorkspace && overview"
              class="small-circle nx-bell"
              aria-label="Notifications"
              :aria-expanded="notifications"
              aria-haspopup="dialog"
              aria-controls="nx-panel"
              @click="notificationPanel.toggle()"
            >
              <svg class="icon" aria-hidden="true"><use href="#ico-bell" /></svg>
              <span v-if="notificationPanel?.unread" class="nx-badge" aria-hidden="true">{{
                notificationPanel.unread
              }}</span></button
            ><span class="avatar" :title="displayName">{{ initials }}</span
            ><button
              ref="mobileToggle"
              class="workspace-mobile-toggle"
              type="button"
              :aria-expanded="mobileOpen"
              aria-controls="workspace-mobile-nav"
              :aria-label="mobileOpen ? 'Close workspace navigation' : 'Open workspace navigation'"
              @click="mobileOpen = !mobileOpen"
            >
              <svg
                class="workspace-menu-icon"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.7"
                stroke-linecap="round"
                aria-hidden="true"
              >
                <path v-if="mobileOpen" d="m6 6 12 12M18 6 6 18" />
                <path v-else d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
          </div>
        </div>
      </header>
      <Transition name="rh-popup" appear
        ><nav
          v-if="mobileOpen"
          ref="mobileNavigation"
          id="workspace-mobile-nav"
          class="workspace-mobile-nav"
          aria-label="Mobile event navigation"
        >
          <button class="workspace-mobile-back" type="button" @click="backFromMobileNavigation">
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.6"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="m14 6-6 6 6 6M8 12h12" />
            </svg>
            My events
          </button>
          <button v-if="accountWorkspace" type="button" @click="navigateMobile('create')">
            Create event
          </button>
          <div v-else class="workspace-mobile-event">
            <span>Your event</span>
            <strong>{{ event?.title }}</strong>
            <small>{{ phase }}</small>
          </div>
          <section
            v-for="group in visibleGroups"
            :key="group.name"
            class="workspace-mobile-group"
            :aria-label="group.name"
          >
            <h2>{{ group.name }}</h2>
            <button
              v-for="item in group.items"
              :key="item.key"
              type="button"
              :aria-current="activeView === item.key ? 'page' : undefined"
              @click="navigateMobile(item.key)"
            >
              <svg class="workspace-mobile-section-icon" width="20" height="20" aria-hidden="true">
                <use :href="`#ico-${item.icon}`" />
              </svg>
              <span>{{ item.label }}</span>
              <svg
                v-if="activeView === item.key"
                class="workspace-mobile-current"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.7"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="m9 5 7 7-7 7" />
              </svg>
            </button>
          </section></nav
      ></Transition>
      <main
        class="main-inner content"
        :inert="mobileOpen || undefined"
        :aria-busy="showPageSkeleton"
        :data-page-loading="showPageSkeleton || undefined"
      >
        <WorkspacePromotionSkeleton
          v-if="
            showPageSkeleton &&
            ['promote', 'discounts', 'discount-form', 'discount-detail'].includes(page)
          "
          :variant="page"
          class="auth-skeleton"
        />
        <AuthenticatedPageSkeleton v-else-if="showPageSkeleton" :variant="skeletonVariant" />
        <section v-if="error && !loading" class="rh-module workspace-empty" role="alert">
          <h1>
            {{
              accountWorkspace ? 'We couldn’t load your events.' : 'We couldn’t load this event.'
            }}
          </h1>
          <p>{{ error }}</p>
          <button class="rh-button rh-button-dark" @click="$emit('retry')">Try again</button>
        </section>
        <WorkspaceEvents
          v-else-if="accountWorkspace"
          :events="events"
          :overview="overview"
          @open="$emit('select-event', $event.id, $event.query)"
          @create="$emit('create')"
        />
        <section v-else-if="!overview && !loading" class="rh-module workspace-empty" role="alert">
          <h1>We couldn’t load this event’s overview.</h1>
          <p>Reload the event details to continue.</p>
          <button class="rh-button rh-button-dark" @click="$emit('retry')">Reload event</button>
        </section>
        <template v-else-if="overview">
          <WorkspaceEventPreview
            v-if="view === 'event-page'"
            :overview="overview"
            @tick="eventClock = $event"
            @navigate="$emit('navigate', $event)"
            @public="$emit('public')"
          />
          <WorkspaceOverview
            v-if="view === 'overview'"
            :key="`${event.id}:${previewState}`"
            :overview="displayedOverview"
            :preview="staticOverview"
            @tick="eventClock = $event"
            :context="overviewContext"
            @context="overviewContext = $event"
            @navigate="navigateOverview"
            @public="$emit('public')"
            @edit="$emit('edit')"
          />
          <WorkspaceEarnings
            v-if="view === 'payout'"
            :key="event.id"
            :event-id="event.id"
            :overview="overview"
            @navigate="$emit('navigate', $event)"
            @refresh="$emit('refresh')"
          />
          <WorkspaceEditor
            v-if="['settings', 'edit'].includes(view)"
            :key="event.id"
            :event-id="event.id"
            :overview="overview"
            @navigate="$emit('navigate', $event)"
            @refresh="$emit('refresh')"
          />
          <WorkspaceViews
            v-if="!['settings', 'edit'].includes(view)"
            :key="event.id"
            v-show="!['overview', 'payout', 'event-page'].includes(view)"
            :page="page"
            :overview="overview"
            :event-id="event.id"
            @navigate="$emit('navigate', $event)"
            @notify="$emit('notify', $event)"
            @public="$emit('public')"
            @edit="$emit('edit')"
            @refresh="$emit('refresh')"
          />
        </template>
      </main>
    </div>
  </div>
</template>
<style src="@/assets/event-workspace/isolation.css"></style>
<style src="@/assets/event-workspace/reference.css"></style>
<style src="@/assets/event-workspace/integration.css"></style>

<style src="@/assets/event-workspace/brand.css"></style>
<style src="@/assets/event-workspace/overview.css"></style>
<style src="@/assets/event-workspace/attendees.css"></style>
<style src="@/assets/event-workspace/sale-panel.css"></style>
<style src="@/assets/event-workspace/checkin.css"></style>
<style src="@/assets/event-workspace/promote.css"></style>
<style src="@/assets/event-workspace/shell.css"></style>
<style src="@/assets/event-workspace/discounts-mobile.css"></style>

<style scoped>
.overview-state-preview {
  display: flex;
  align-items: center;
  gap: var(--ds-space-8);
  min-width: 0;
}
.overview-state-preview-label {
  white-space: nowrap;
  font-size: var(--ds-size-small);
  color: var(--ds-color-text-secondary);
}
.overview-state-preview select {
  width: 210px;
  max-width: 100%;
  min-height: 40px;
  font-size: var(--ds-size-small);
}
@media (max-width: 760px) {
  .overview-state-preview-label {
    display: none;
  }
  .overview-state-preview select {
    width: 112px;
  }
  .topbar--state-preview {
    height: auto;
    min-height: 63px;
  }
  .topbar--state-preview .main-inner {
    flex-wrap: wrap;
    padding-block: var(--ds-space-12);
  }
  .topbar--state-preview .top-actions {
    max-width: 100%;
    flex-wrap: wrap;
    margin-inline-start: auto;
  }
}
.event-workspace[data-navigation-cue='attendees'] [data-overview-nav='attendees'],
.event-workspace[data-navigation-cue='share'] [data-overview-nav='share'],
.event-workspace[data-navigation-cue='settings'] [data-overview-nav='settings'],
.event-workspace[data-navigation-cue='email'] [data-overview-nav='email'],
.event-workspace[data-navigation-cue='checkin'] [data-overview-nav='checkin'],
.event-workspace[data-navigation-cue='payout'] [data-overview-nav='payout'],
.event-workspace[data-navigation-cue='create-discount'] :deep(#rh-d13-create),
.event-workspace[data-navigation-cue='event-page'] :deep([data-overview-preview]) {
  text-decoration-line: underline;
  text-decoration-color: var(--ds-color-brand-accent);
  text-decoration-thickness: 1px;
  text-underline-offset: 6px;
}

.main-inner[data-page-loading] > :not(.auth-skeleton) {
  display: none !important;
}
</style>
