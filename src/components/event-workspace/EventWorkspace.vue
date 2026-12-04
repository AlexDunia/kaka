<script setup>
import AuthenticatedPageSkeleton from '@/components/AuthenticatedPageSkeleton.vue'
import WorkspacePromotionSkeleton from './WorkspacePromotionSkeleton.vue'
import { usePageLoading } from '@/composables/usePageLoading'
import { workspaceSkeletonVariant } from './workspaceSkeleton'
import { pngIconUrl } from '@/constants/pngIcons'
import { isDiscountWorkspace, discountDestination } from './discountRoutes'
import { bookingHeader } from './bookingNavigation'
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { createOverviewNavigator } from './overviewNavigation'
import designTokens from '@/design-system/tokens.json'
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import WorkspaceIcons from './WorkspaceIcons.vue'
import WorkspaceOverview from './WorkspaceOverview.vue'
import WorkspaceEditor from './WorkspaceEditor.vue'
import WorkspaceViews from './WorkspaceViews.vue'
import WorkspaceEarnings from './WorkspaceEarnings.vue'
import WorkspaceNotifications from './WorkspaceNotifications.vue'
import WorkspaceEventPreview from './WorkspaceEventPreview.vue'
import WorkspaceEvents from './WorkspaceEvents.vue'
import { overviewStage } from './overviewModel'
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
const stage = computed(() => overviewStage(props.overview?.event || props.event))
const activeView = computed(() =>
  props.view === 'purchase'
    ? 'attendees'
    : props.view === 'promo'
      ? 'share'
      : props.view === 'event-page'
        ? 'overview'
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
  bookingHeader(props.view, route.query, attendeeMode.value === 'free'),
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
      props.view,
      route.query.tab,
      props.event?.id,
      route.query.screen,
      route.query.order,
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
      ['promote', 'discounts', 'attendees', 'checkin', 'earnings', 'settings', 'edit'].includes(
        page.value,
      )
    ),
)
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
      const timer = setTimeout(finish, Number.parseFloat(designTokens.motion.success))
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
  () =>
    ({ upcoming: 'Upcoming', live: 'Live now', ended: 'Event ended', draft: 'Draft' })[
      props.event?.phase
    ] || 'Your event',
)
</script>
<template>
  <div
    class="event-workspace"
    :class="{ 'amounts-hidden': amountsHidden }"
    :data-rh-page="page"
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
      <header class="topbar">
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
              <span v-if="notificationPanel?.pending?.length" class="nx-badge" aria-hidden="true">{{
                notificationPanel.pending.length
              }}</span></button
            ><span class="avatar" :title="displayName">{{ initials }}</span
            ><button
              class="workspace-mobile-toggle"
              :aria-expanded="mobileOpen"
              aria-controls="workspace-mobile-nav"
              aria-label="Open workspace navigation"
              @click="mobileOpen = !mobileOpen"
            >
              <svg class="icon" aria-hidden="true"><use href="#ico-menu" /></svg>
            </button>
          </div>
        </div>
      </header>
      <div
        v-if="navigationGuide"
        class="overview-navigation-guide"
        role="status"
        aria-live="polite"
      >
        <span class="rh-sr">Opening </span>
        <template v-for="(label, index) in navigationGuide.labels" :key="index">
          <span v-if="index" aria-hidden="true"> ? </span>
          <span :class="{ 'is-current': index === navigationGuide.index }">{{ label }}</span>
        </template>
      </div>
      <Transition name="rh-popup" appear
        ><nav
          v-if="mobileOpen"
          id="workspace-mobile-nav"
          class="workspace-mobile-nav"
          aria-label="Mobile event navigation"
        >
          <button @click="$emit('back')">My events</button>
          <button v-if="accountWorkspace" @click="navigateMobile('create')">Create event</button>
          <strong v-else>{{ event?.title }}</strong
          ><template v-for="group in visibleGroups" :key="group.name"
            ><span>{{ group.name }}</span
            ><button
              v-for="item in group.items"
              :key="item.key"
              :aria-current="activeView === item.key ? 'page' : undefined"
              @click="navigateMobile(item.key)"
            >
              {{ item.label }}
            </button></template
          >
        </nav></Transition
      >
      <main
        class="main-inner content"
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
            @navigate="$emit('navigate', $event)"
            @public="$emit('public')"
          />
          <WorkspaceOverview
            v-if="view === 'overview'"
            :overview="overview"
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
<style src="@/assets/event-workspace/checkin.css"></style>
<style src="@/assets/event-workspace/promote.css"></style>
<style src="@/assets/event-workspace/shell.css"></style>
<style src="@/assets/event-workspace/discounts-mobile.css"></style>

<style scoped>
.overview-navigation-guide {
  position: fixed;
  z-index: 100;
  bottom: var(--ds-space-24);
  left: 50%;
  transform: translateX(-50%);
  max-width: calc(100vw - var(--ds-space-32));
  padding: var(--ds-space-12) var(--ds-space-16);
  border: 1px solid var(--ds-color-border);
  border-radius: var(--ds-radius-control);
  background: var(--ds-color-surface);
  color: var(--ds-color-text-secondary);
  box-shadow: var(--ds-shadow-card);
  font-size: var(--ds-size-small);
  pointer-events: none;
}
.overview-navigation-guide .is-current {
  color: var(--ds-color-brand);
  font-weight: var(--ds-weight-semibold);
}
.event-workspace[data-navigation-cue='attendees'] [data-overview-nav='attendees'],
.event-workspace[data-navigation-cue='share'] [data-overview-nav='share'],
.event-workspace[data-navigation-cue='settings'] [data-overview-nav='settings'],
.event-workspace[data-navigation-cue='email'] [data-overview-nav='email'],
.event-workspace[data-navigation-cue='checkin'] [data-overview-nav='checkin'],
.event-workspace[data-navigation-cue='payout'] [data-overview-nav='payout'],
.event-workspace[data-navigation-cue='discounts'] :deep(#rh-promo-tab-discounts),
.event-workspace[data-navigation-cue='promotion'] :deep(#rh-promo-tab-promotion),
.event-workspace[data-navigation-cue='create-discount'] :deep(#rh-d13-create),
.event-workspace[data-navigation-cue='details'] :deep(#event-editor-tab-details),
.event-workspace[data-navigation-cue='event-page'] :deep([data-overview-preview]) {
  animation: overview-navigation-cue var(--ds-motion-success) ease-in-out;
  outline: 2px solid var(--ds-color-brand);
  outline-offset: 2px;
}
@keyframes overview-navigation-cue {
  50% {
    box-shadow: 0 0 0 4px var(--ds-color-brand-soft);
  }
}

.main-inner[data-page-loading] > :not(.auth-skeleton) {
  display: none !important;
}
</style>
