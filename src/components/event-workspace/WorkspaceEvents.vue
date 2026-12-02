<script setup>
import AuthenticatedEmoji from '@/components/AuthenticatedEmoji.vue'
import { pngIconUrl } from '@/constants/pngIcons'
import { computed } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useDashboardStore } from '@/stores/dashboard'
import { overviewEventDate } from './overviewModel'

import { formatNumber as number } from '@/utils/dashboardFormat'

const props = defineProps({ events: { type: Array, default: () => [] }, overview: Object })
const emit = defineEmits(['open', 'create'])
const auth = useAuthStore(),
  dashboard = useDashboardStore()
const firstName = computed(() => auth.user?.first_name || auth.user?.name?.split(' ')[0] || '')
const eventOverview = (event) =>
  dashboard.getOverview(event.id) ||
  (String(props.overview?.event?.id) === String(event.id) ? props.overview : null)
const events = computed(() =>
  props.events.map((event) => ({ ...event, ...eventOverview(event)?.event })),
)
const firstEvent = computed(() => !events.value.length && dashboard.eventsTotal === 0)
const eventSales = (event) => eventOverview(event)?.sales
const upcoming = computed(() => events.value.filter((event) => event.phase === 'upcoming'))
const featured = computed(
  () =>
    [...upcoming.value].sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at))[0] ||
    events.value[0],
)
const totals = computed(() => null)
const recent = computed(() => [])
const cover = (event) =>
  event?.cover_image
    ? { backgroundImage: `url(${JSON.stringify(event.cover_image)})` }
    : { backgroundImage: 'none' }
const phase = (event) =>
  ({ upcoming: 'Upcoming', live: 'Live now', ended: 'Event ended', draft: 'Draft' })[event.phase] ||
  'Your event'
const href = (event, query = {}) =>
  `${import.meta.env.BASE_URL}dashboard/events/${encodeURIComponent(event.id)}${Object.keys(query).length ? `?${new URLSearchParams(query)}` : ''}`
const open = (event, query = {}) => emit('open', { id: event.id, query })
const initials = (name) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
function datePart(event, options) {
  const date = new Date(event?.starts_at)
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat('en-GB', {
        timeZone: event.timezone || 'Africa/Lagos',
        ...options,
      }).format(date)
    : '—'
}
</script>

<template>
  <section
    class="rh-screen rh29-workspace-screen"
    data-route="events"
    aria-labelledby="rh29-home-title"
  >
    <nav v-if="dashboard.eventsLastPage > 1" class="rh-form-actions" aria-label="Event pages">
      <button
        class="rh-button rh-button-outline"
        :disabled="dashboard.eventsLoading || dashboard.eventsPage <= 1"
        @click="dashboard.fetchEvents({ page: dashboard.eventsPage - 1 }).catch(() => {})"
        :aria-busy="dashboard.eventsLoading"
      >
        Previous events
      </button>
      <span
        >Page {{ dashboard.eventsPage }} of {{ dashboard.eventsLastPage }} ·
        {{ dashboard.eventsTotal }} events</span
      >
      <button
        class="rh-button rh-button-outline"
        :disabled="dashboard.eventsLoading || dashboard.eventsPage >= dashboard.eventsLastPage"
        @click="dashboard.fetchEvents({ page: dashboard.eventsPage + 1 }).catch(() => {})"
      >
        Next events
      </button>
    </nav>
    <p v-if="dashboard.eventsError" class="rh-note" role="alert">{{ dashboard.eventsError }}</p>
    <section class="rh29-home-hero">
      <div class="rh29-home-inner rh29-hero-layout">
        <div class="rh29-home-hero-copy">
          <h1 id="rh29-home-title">
            <AuthenticatedEmoji name="calendar" /> Hello<span v-if="firstName"
              >, <span class="rh29-greeting-name">{{ firstName }}</span></span
            >.
          </h1>
          <p>
            {{
              firstEvent
                ? 'Create your first event to start welcoming attendees.'
                : 'Your events are ready for you. Check your tickets, welcome your attendees and plan what’s next.'
            }}
          </p>
          <div class="rh29-home-hero-actions">
            <a
              v-if="featured"
              class="rh29-hero-primary"
              :href="href(featured)"
              @click.prevent="open(featured)"
              >Open your event
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <image
                  :href="pngIconUrl('next')"
                  width="24"
                  height="24"
                  preserveAspectRatio="xMidYMid meet"
                /></svg
            ></a>
            <button v-else class="rh29-hero-primary" type="button" @click="emit('create')">
              Create event
            </button>
          </div>
        </div>
      </div>
    </section>
    <div id="rh29-dashboard-content" class="rh29-home-inner rh29-home-content">
      <div v-if="events.length" class="rh29-home-sectiontop">
        <div>
          <span class="rh29-overline">At a glance</span>
          <h2><AuthenticatedEmoji name="info" />See how your events are doing</h2>
        </div>
      </div>
      <div v-if="events.length" class="rh29-overall-kpis" aria-label="Your event overview">
        <article class="rh29-kpi">
          <span class="rh29-kpi-label"
            ><img :src="pngIconUrl('calendar')" width="24" height="24" alt="" />Your upcoming
            events</span
          ><strong>{{ number(upcoming.length) }}</strong
          ><small>{{
            upcoming.length === 1
              ? 'You have one event coming up in this list'
              : `You have ${number(upcoming.length)} events coming up in this list`
          }}</small>
        </article>
        <article class="rh29-kpi">
          <span class="rh29-kpi-label"
            ><img :src="pngIconUrl('ticket')" width="24" height="24" alt="" />Your tickets
            sold</span
          ><strong>{{ totals ? number(totals.sold) : '—' }}</strong
          ><small>Open your events to see what you’ve sold</small>
        </article>
        <article class="rh29-kpi">
          <span><AuthenticatedEmoji name="ticket" />Your tickets remaining</span
          ><strong>{{ totals ? number(totals.available) : '—' }}</strong
          ><small>{{
            totals
              ? `You have ${number(totals.capacity)} tickets available`
              : 'Open your event to see your available tickets'
          }}</small>
        </article>
      </div>
      <div id="rh29-your-events" class="rh29-home-sectiontop rh29-events-section-heading">
        <div>
          <span class="rh29-overline">Made by you</span>
          <h2>
            <AuthenticatedEmoji name="calendar" />
            {{ firstEvent ? 'Your first event starts here' : 'Your events' }}
            <span v-if="!firstEvent" class="rh29-event-counter">{{
              dashboard.eventsTotal || events.length
            }}</span>
          </h2>
          <p>
            {{
              firstEvent
                ? 'Add your event details, choose your tickets and publish when you’re ready.'
                : 'Choose your event to see your sales, manage your tickets and get ready for your attendees.'
            }}
          </p>
        </div>
      </div>
      <div id="rh29-event-grid" class="rh29-event-grid">
        <a
          v-for="event in events"
          :key="event.id"
          class="rh29-event-card"
          :href="href(event)"
          @click.prevent="open(event)"
        >
          <div class="rh29-event-cover mini-cover" :style="cover(event)">
            <span class="rh29-event-status"><i aria-hidden="true" />{{ phase(event) }}</span>
          </div>
          <div class="rh29-event-card-body">
            <div class="rh29-event-title-row">
              <h3><AuthenticatedEmoji name="calendar" />{{ event.title }}</h3>
              <span class="rh29-card-open" aria-hidden="true"
                ><svg viewBox="0 0 24 24">
                  <image
                    :href="pngIconUrl('next')"
                    width="24"
                    height="24"
                    preserveAspectRatio="xMidYMid meet"
                  /></svg
              ></span>
            </div>
            <p class="rh29-event-date">
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <image
                  :href="pngIconUrl('calendar')"
                  width="24"
                  height="24"
                  preserveAspectRatio="xMidYMid meet"
                /></svg
              ><span>{{ overviewEventDate(event) }}</span>
            </p>
            <p class="rh29-event-venue">
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <image
                  :href="pngIconUrl('location')"
                  width="24"
                  height="24"
                  preserveAspectRatio="xMidYMid meet"
                /></svg
              ><span>{{ event.venue || 'Venue to be confirmed' }}</span>
            </p>
            <div v-if="eventSales(event)" class="rh29-event-progress">
              <div>
                <span>Your tickets sold</span
                ><strong
                  >{{ number(eventSales(event).units_sold) }} of
                  {{ number(eventSales(event).capacity_units) }}</strong
                >
              </div>
              <div class="rh29-progress-track">
                <i
                  :style="{
                    width: `${Math.min(100, Math.max(0, eventSales(event).sold_percent || 0))}%`,
                  }"
                />
              </div>
            </div>
            <span class="rh29-event-card-cta"
              >View your event details
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <image
                  :href="pngIconUrl('next')"
                  width="24"
                  height="24"
                  preserveAspectRatio="xMidYMid meet"
                /></svg
            ></span>
          </div>
        </a>
        <button class="rh29-new-event-card" type="button" @click="emit('create')">
          <span class="rh29-plus-circle"></span
          ><strong>{{ firstEvent ? 'Create your first event' : 'Create a new event' }}</strong
          ><span>Start with your event name and date.</span>
        </button>
      </div>
      <div v-if="featured" class="rh29-dashboard-bottom-grid">
        <section class="rh29-activity-card" aria-labelledby="rh29-activity-title">
          <div class="rh29-section-card-head rh-card-heading">
            <div>
              <h2 id="rh29-activity-title">
                <AuthenticatedEmoji name="document" />Your latest ticket purchases
              </h2>
              <p>Open your event to see your guests and ticket sales.</p>
            </div>
            <a
              :href="href(featured, { view: 'attendees' })"
              @click.prevent="open(featured, { view: 'attendees' })"
              >See your attendees</a
            >
          </div>
          <a
            v-for="order in recent"
            :key="`${order.event.id}:${order.id}`"
            class="rh29-activity-row"
            :href="href(order.event, { view: 'purchase', order: order.id })"
            @click.prevent="open(order.event, { view: 'purchase', order: order.id })"
            ><span class="rh29-activity-icon">{{ initials(order.buyer) }}</span
            ><span class="rh29-activity-copy"
              ><strong
                >{{ order.buyer }} bought {{ order.ticketIds.length }}
                {{ order.ticketIds.length === 1 ? 'ticket' : 'tickets' }}</strong
              ><small>{{ order.event.title }} · {{ order.purchased }}</small></span
            ><svg aria-hidden="true" viewBox="0 0 24 24">
              <image
                :href="pngIconUrl('next')"
                width="24"
                height="24"
                preserveAspectRatio="xMidYMid meet"
              /></svg
          ></a>
          <p v-if="!recent.length" class="rh-note">
            You can find your latest ticket purchases inside each event.
          </p>
        </section>
        <section class="rh29-next-card" aria-labelledby="rh29-next-title">
          <span class="rh29-overline">{{ phase(featured) }}</span>
          <h2 id="rh29-next-title"><AuthenticatedEmoji name="calendar" />{{ featured.title }}</h2>
          <div class="rh29-next-date">
            <strong>{{ datePart(featured, { day: 'numeric' }) }}</strong
            ><span
              ><b>{{ datePart(featured, { month: 'short' }) }}</b
              ><small>{{ datePart(featured, { weekday: 'long', year: 'numeric' }) }}</small></span
            >
          </div>
          <p>See how your event is coming along and check your ticket sales.</p>
          <a class="rh29-next-link" :href="href(featured)" @click.prevent="open(featured)"
            >Open your event overview
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <image
                :href="pngIconUrl('next')"
                width="24"
                height="24"
                preserveAspectRatio="xMidYMid meet"
              /></svg
          ></a>
        </section>
      </div>
    </div>
  </section>
</template>

<style>
#app .event-workspace [data-route='events'] .rh29-home-hero {
  width: var(--rh-auth-page-width);
  max-width: var(--ds-rhythm-page-max);
  margin: 0 auto;
  background: var(--ds-color-brand-soft);
  color: var(--ds-color-text);
  border: 0;
  border-radius: var(--ds-radius-overlay);
}
#app .event-workspace [data-route='events'] .rh29-home-hero::before {
  content: none;
}
#app .event-workspace [data-route='events'] .rh29-hero-layout {
  box-sizing: border-box;
  width: 100% !important;
  max-width: none !important;
  min-height: 0;
  display: block;
  padding: var(--ds-space-32);
}
#app .event-workspace [data-route='events'] .rh29-home-hero h1 {
  color: var(--ds-color-text);
  font-size: clamp(28px, 3vw, 36px);
  letter-spacing: -0.5px;
  margin-bottom: var(--ds-space-12);
  overflow-wrap: anywhere;
}
#app .event-workspace [data-route='events'] .rh29-greeting-name {
  color: var(--ds-color-brand);
}
#app .event-workspace [data-route='events'] .rh29-home-hero p {
  color: var(--ds-color-text-secondary);
  font-size: var(--ds-size-body);
}
#app .event-workspace [data-route='events'] .rh29-home-hero-actions {
  margin-top: var(--ds-space-24);
}
#app .event-workspace [data-route='events'] .rh29-hero-primary {
  background: var(--ds-color-action);
  color: var(--ds-color-on-action);
  border-color: var(--ds-color-action);
  gap: var(--ds-space-12);
}
#app
  .event-workspace
  [data-route='events']
  :is(.rh29-kpi, .rh29-event-card, .rh29-activity-card, .rh29-next-card) {
  background: var(--ds-color-surface);
  border: 1px solid var(--ds-color-border-card);
  border-radius: var(--ds-radius-card);
  box-shadow: var(--ds-shadow-card);
}
#app .event-workspace [data-route='events'] .rh29-kpi {
  padding: var(--ds-rhythm-card-padding);
  gap: var(--ds-space-12);
  min-width: 0;
}
#app .event-workspace [data-route='events'] .rh29-kpi-label {
  display: flex;
  align-items: center;
  gap: var(--ds-space-12);
  color: var(--ds-color-text-secondary);
  font-size: var(--ds-size-body);
}
#app .event-workspace [data-route='events'] .rh29-kpi-label img {
  flex-shrink: 0;
  object-fit: contain;
}
#app .event-workspace [data-route='events'] .rh29-kpi > strong {
  font-size: var(--ds-size-metric);
  margin: 0;
  letter-spacing: normal;
}
#app .event-workspace [data-route='events'] .rh29-kpi > small {
  color: var(--ds-color-text-muted);
  font-size: var(--ds-size-small);
}
#app
  .event-workspace
  [data-route='events']
  :is(.rh29-event-date, .rh29-event-venue, .rh29-event-card-cta, .rh29-next-link) {
  gap: var(--ds-space-12);
}
#app .event-workspace [data-route='events'] .rh29-event-card-body {
  padding: var(--ds-space-32);
}
@media (max-width: 800px) {
  #app .event-workspace [data-route='events'] .rh29-hero-layout {
    padding: var(--ds-space-32) var(--ds-space-24);
  }
  #app .event-workspace [data-route='events'] .rh29-overall-kpis {
    grid-template-columns: minmax(0, 1fr);
  }
  #app .event-workspace [data-route='events'] :is(.rh29-kpi, .rh29-event-card-body) {
    padding: var(--ds-rhythm-card-padding-mobile);
  }
}
</style>
