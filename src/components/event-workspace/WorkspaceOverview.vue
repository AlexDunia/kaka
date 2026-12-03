<script setup>
import AuthenticatedEmoji from '@/components/AuthenticatedEmoji.vue'
import { pngIconUrl } from '@/constants/pngIcons'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { getDashboardSalesWeek } from '@/services/dashboardService'
import WorkspaceWeeklySnapshot from './WorkspaceWeeklySnapshot.vue'
import {
  formatMoneyMinor as money,
  formatNumber as number,
  formatPercent as percent,
  unitNoun,
} from '@/utils/dashboardFormat'
import { useWorkspacePrivacy } from '@/composables/useWorkspacePrivacy'

import {
  clampPercent,
  daysUntilEvent,
  leadingBuyerSources,
  overviewEventDate,
  salesChart,
  weeklySales,
} from './overviewModel'
const props = defineProps({ overview: { type: Object, required: true } })
const emit = defineEmits(['navigate', 'public', 'edit'])
const { amountsHidden: hidden, toggleAmounts } = useWorkspacePrivacy()
const chartScroll = ref(null)
const selectedWeek = ref('')
const privacyStatus = ref('')
const detailWeek = ref('')
const weekDetails = ref(null)
const weekLoading = ref(false)
const weekError = ref('')
let weekRequest
let mounted = false
async function openWeek(point) {
  selectedWeek.value = point.date
  if (detailWeek.value === point.date && (weekLoading.value || weekDetails.value)) return
  detailWeek.value = point.date
  weekRequest?.abort()
  const request = new AbortController()
  weekRequest = request
  weekDetails.value = null
  weekLoading.value = true
  weekError.value = ''
  const skeletonReady = new Promise((resolve) => setTimeout(resolve, 1000))
  try {
    const data = await getDashboardSalesWeek(event.value.id, point.date, { signal: request.signal })
    await skeletonReady
    if (weekRequest === request && !request.signal.aborted) weekDetails.value = data
  } catch {
    await skeletonReady
    if (weekRequest === request && !request.signal.aborted)
      weekError.value = 'We couldn’t load this week. Please try again.'
  } finally {
    if (weekRequest === request) weekLoading.value = false
  }
}
const salesPeriod = ref('all')
const periodDetails = ref(null)
const periodLoading = ref(true)
const periodError = ref('')
let periodRequest
async function openSalesPeriod(period) {
  if (periodRequest && salesPeriod.value === period && (periodLoading.value || periodDetails.value))
    return
  salesPeriod.value = period
  periodRequest?.abort()
  const request = new AbortController()
  periodRequest = request
  periodDetails.value = null
  periodLoading.value = true
  periodError.value = ''
  const skeletonReady = new Promise((resolve) => setTimeout(resolve, 1000))
  try {
    const data = await getDashboardSalesWeek(event.value.id, period, { signal: request.signal })
    await skeletonReady
    if (periodRequest === request && !request.signal.aborted) periodDetails.value = data
  } catch {
    await skeletonReady
    if (periodRequest === request && !request.signal.aborted)
      periodError.value = "We couldn't load your sales stats. Please try again."
  } finally {
    if (periodRequest === request) periodLoading.value = false
  }
}
function closeWeek() {
  weekRequest?.abort()
  detailWeek.value = ''
  weekDetails.value = null
}
watch(
  () => props.overview.event?.id,
  () => {
    closeWeek()
    selectedWeek.value = ''
    periodRequest?.abort()
    periodRequest = null
    periodDetails.value = null
    periodError.value = ''
    salesPeriod.value = currentWeek.value || 'all'
    if (mounted) void openSalesPeriod(currentWeek.value || 'all')
  },
)
onBeforeUnmount(() => {
  weekRequest?.abort()
  periodRequest?.abort()
})
const detailPoint = computed(() => points.value.find((point) => point.date === detailWeek.value))
const detailNumber = computed(
  () => points.value.findIndex((point) => point.date === detailWeek.value) + 1,
)
const dayName = (value) =>
  new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(`${value}T12:00:00Z`))
const event = computed(() => props.overview.event || {})
const arrivedGuests = computed(() => props.overview.metrics?.actual_attendance ?? null)
const metricGroups = computed(() => props.overview.metrics?.by_currency || [])
const registrationGuestTotal = computed(() =>
  metricGroups.value.length
    ? metricGroups.value.reduce((total, group) => total + group.admissions_covered, 0)
    : null,
)
// An order can contain different currencies in historical data; do not sum distinct-order counts.
const registrationOrders = computed(() =>
  metricGroups.value.length === 1 ? metricGroups.value[0].orders : null,
)
const sales = computed(() => props.overview.sales || {})
const revenue = computed(() => props.overview.revenue || {})
const traffic = computed(() => props.overview.traffic || {})
const tiers = computed(() => props.overview.ticket_types || [])
const isFree = computed(() => event.value.ticket_mode === 'free')
const bookingNoun = (count) =>
  isFree.value ? (count === 1 ? 'place' : 'places') : count === 1 ? 'ticket' : 'tickets'
const unitAction = computed(() => (isFree.value ? 'taken' : 'sold'))
const bookingTrend = computed(() => {
  if (sales.value.this_week_units === 0)
    return isFree.value ? 'No registrations this week yet' : 'No tickets sold this week yet'
  const change = sales.value.week_growth_percent
  if (change == null)
    return isFree.value ? 'Guests are registering this week' : 'Guests are buying tickets this week'
  if (sales.value.week_growth_state === 'flat') return 'Keeping pace with last week'
  if (sales.value.week_growth_state === 'new')
    return isFree.value ? 'Guests are registering this week' : 'Guests are buying tickets this week'
  if (!['up', 'down'].includes(sales.value.week_growth_state))
    return isFree.value ? 'Your registrations so far' : 'Your ticket sales so far'
  return `${percent(Math.abs(change))} ${change > 0 ? 'more' : 'fewer'} ${isFree.value ? 'registrations' : 'tickets sold'} than last week`
})
const ticketSummary = computed(() => {
  const { units_sold: booked, capacity_units: capacity, available_units: available } = sales.value
  if (event.value.phase === 'ended' && booked != null && capacity != null)
    return isFree.value
      ? `Guests registered for ${number(booked)} out of ${number(capacity)} places.`
      : `You sold ${number(booked)} out of ${number(capacity)} ${bookingNoun(capacity)}.`
  if (booked === 0)
    return isFree.value ? 'No one has registered yet.' : 'No one has bought a ticket yet.'
  if (booked > 0 && capacity > 0 && booked >= capacity)
    return isFree.value ? 'All places have been taken.' : 'Your event is sold out!'
  if (['upcoming', 'live'].includes(event.value.phase) && available > 0)
    return `You have ${number(available)} ${bookingNoun(available)} left.`
  return capacity != null
    ? `Out of ${number(capacity)} ${bookingNoun(capacity)}`
    : isFree.value
      ? 'Your registrations so far'
      : 'Your ticket sales so far'
})
const conversionMessage = computed(() => {
  if (!traffic.value.unique_visitors) return 'Your first recorded visit will show up here.'
  if (!traffic.value.converted_visitors)
    return isFree.value
      ? 'No registrations from these visits yet.'
      : 'No one has bought a ticket through these visits yet.'
  return isFree.value
    ? 'of recorded visitors registered for your event'
    : 'of visitors bought tickets'
})
const averageNote = computed(() => {
  if (isFree.value) return 'Guests can register for free.'
  const buyers = props.overview.buyers?.unique_buyers
  if (!buyers) return 'Your average will appear after guests buy tickets.'
  return `From ${number(buyers)} ${buyers === 1 ? 'ticket buyer' : 'ticket buyers'}`
})
const sources = computed(() => leadingBuyerSources(props.overview.sources))
const hasBookings = computed(() => tiers.value.some((tier) => tier.sold_units > 0))
const sourceLabel = (source) => (source.source_code === 'direct' ? 'Your event link' : source.label)
const phase = computed(
  () =>
    ({ upcoming: 'Upcoming', live: 'Live now', ended: 'Event ended', draft: 'Draft' })[
      event.value.phase
    ] || 'Your event',
)
const daysToGo = computed(() => daysUntilEvent(event.value))
const eventDate = computed(() => overviewEventDate(event.value))
const amount = (value, compact = false) =>
  hidden.value
    ? '\u2022\u2022\u2022\u2022\u2022\u2022'
    : money(value, revenue.value.currency || 'NGN', { compact })
const weeks = computed(() => weeklySales(props.overview.sales_trend?.all || []))
const chart = computed(() => salesChart(weeks.value))
watch(
  weeks,
  async (value) => {
    if (!value.some((point) => point.date === selectedWeek.value)) {
      selectedWeek.value = value[0]?.date || ''
      detailWeek.value = selectedWeek.value
      await nextTick()
      if (chartScroll.value) chartScroll.value.scrollLeft = 0
      if (mounted && value[0]) void openWeek(value[0])
    }
  },
  { immediate: true },
)
const points = computed(() => chart.value.points)
onMounted(() => {
  mounted = true
  void openSalesPeriod(currentWeek.value || 'all')
  if (points.value[0]) void openWeek(points.value[0])
})
const ceiling = computed(() => chart.value.maximum)
const chartTicks = computed(() => Array.from({ length: 5 }, (_, i) => ceiling.value * (1 - i / 4)))
const weeklyLine = computed(() =>
  points.value
    .map((point, i) => `${(i + 0.5) * 100},${180 * (1 - point.units_sold / ceiling.value)}`)
    .join(' '),
)
const chartTotal = computed(() =>
  points.value.reduce((total, point) => total + point.units_sold, 0),
)
const currentWeek = computed(() => {
  try {
    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: event.value.timezone || 'Africa/Lagos',
    }).format(new Date(props.overview.generated_at || Date.now()))
    return weeklySales([{ date: today }])[0]?.date
  } catch {
    return null
  }
})
const progress = (value) => `${clampPercent(value)}%`
const trendPositive = computed(() => sales.value.week_growth_state !== 'down')
function togglePrivacy() {
  toggleAmounts()
  privacyStatus.value = hidden.value ? 'Money hidden.' : 'Money visible.'
}
function destination(view, query = {}) {
  const params = new URLSearchParams({ view, ...query })
  return `${import.meta.env.BASE_URL}dashboard/events/${encodeURIComponent(event.value.id)}?${params}`
}
function followOverviewLink(event, view, query = {}) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  navigate(view, query)
}
function navigate(view, query = {}) {
  emit('navigate', Object.keys(query).length ? { view, ...query } : view)
}
function chartDate(value) {
  const date = new Date(`${value}T12:00:00Z`)
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(date)
    : value
}
function chartWeekRange(point, month = 'short') {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month,
    year: 'numeric',
    timeZone: 'UTC',
  }).formatRange(new Date(`${point.date}T12:00:00Z`), new Date(`${point.end_date}T12:00:00Z`))
}
</script>

<template>
  <section
    id="event-preview"
    class="event-ribbon event-hero rh-overview-section"
    :data-phase="event.phase"
    :class="{ 'has-event-cover': Boolean(event.cover_image) }"
    :style="
      event.cover_image ? { '--event-cover': `url(${JSON.stringify(event.cover_image)})` } : {}
    "
    aria-labelledby="event-name"
  >
    <div class="event-hero-main">
      <div class="event-hero-top">
        <span v-if="event.phase !== 'ended'" class="status"><i class="dot"></i>{{ phase }}</span>
        <div class="event-title-line">
          <h1 id="event-name">{{ event.title }}</h1>
        </div>
        <div class="title-meta hero-meta">
          <span
            ><svg class="icon" aria-hidden="true"><use href="#ico-calendar" /></svg
            >{{ eventDate }}</span
          >
          <span
            ><svg class="icon" aria-hidden="true"><use href="#ico-pin" /></svg
            >{{ event.venue || 'Venue to be confirmed' }}</span
          >
        </div>
        <div class="heading-actions hero-actions">
          <a
            class="btn btn-dark"
            :href="destination('event-page')"
            data-overview-preview
            @click="followOverviewLink($event, 'event-page')"
          >
            View event page
          </a>
          <a
            class="btn btn-quiet"
            :href="destination('edit', { tab: 'details' })"
            @click="followOverviewLink($event, 'edit', { tab: 'details' })"
          >
            Edit event
          </a>
        </div>
        <div
          v-if="daysToGo != null && daysToGo >= 0 && event.phase === 'upcoming'"
          class="hero-countdown"
        >
          <strong>{{ daysToGo }}</strong>
          <div>
            <span>{{ daysToGo === 1 ? 'day to go' : 'days to go' }}</span
            ><small>until your event</small>
          </div>
        </div>
        <div v-else-if="event.phase !== 'ended'" class="hero-countdown">
          <strong>{{ phase }}</strong>
        </div>
      </div>
    </div>
  </section>
  <section
    v-if="event.ticket_mode === 'free'"
    id="rh-free-overview"
    class="rh-overview-section rh-free-overview"
  >
    <div class="section-title">
      <div>
        <h2 id="rh-free-overview-title">
          <AuthenticatedEmoji name="calendar" />Your registrations
        </h2>
        <p>See who has registered and who has arrived.</p>
      </div>
    </div>
    <div class="rh-summary-grid rh-v19-summary">
      <article class="rh-summary-card">
        <span>Registrations</span><strong>{{ registrationOrders ?? 'Not available' }}</strong>
      </article>
      <article class="rh-summary-card">
        <span>Guests registered</span
        ><strong>{{ registrationGuestTotal ?? 'Not available' }}</strong>
      </article>
      <article class="rh-summary-card">
        <span>Guests who have arrived</span><strong>{{ arrivedGuests ?? 'Not available' }}</strong>
      </article>
    </div>
    <a
      class="rh-button rh-button-outline"
      :href="destination('attendees')"
      @click="followOverviewLink($event, 'attendees')"
      >View registrations</a
    >
  </section>
  <section id="rh-overview-glance" class="rh-overview-section" aria-labelledby="glance-title">
    <div class="section-title glance-heading">
      <div>
        <h2 id="glance-title">
          <AuthenticatedEmoji name="chart" />{{
            event.phase === 'ended' ? "Here's how your event did" : "Here's how your event is doing"
          }}
        </h2>
      </div>
      <div class="glance-actions">
        <button
          class="privacy-toggle"
          type="button"
          :aria-pressed="hidden"
          @click="togglePrivacy"
          :aria-label="hidden ? 'Show money' : 'Hide money'"
          :title="hidden ? 'Show money on this page' : 'Hide money on this page'"
        >
          <span>{{ hidden ? 'Show money' : 'Hide money' }}</span>
        </button>
      </div>
    </div>
    <p class="rh-sr" role="status" aria-live="polite">{{ privacyStatus }}</p>
    <div class="metrics-surface">
      <article class="metric">
        <div class="metric-label">
          {{ isFree ? 'Your guests have registered for' : "You've sold"
          }}<svg class="icon" aria-hidden="true">
            <use href="#ico-ticket" />
          </svg>
        </div>
        <div class="metric-value">
          {{ number(sales.units_sold) }} {{ bookingNoun(sales.units_sold) }}
        </div>
        <div class="metric-foot">
          <span>{{ ticketSummary }}</span>
        </div>
        <div class="mini-progress"><i :style="{ width: progress(sales.sold_percent) }" /></div>
      </article>
      <article class="metric revenue-metric">
        <div class="metric-label">
          {{ isFree ? 'Your ticket charges' : "You've made from ticket sales"
          }}<svg class="icon" aria-hidden="true"><use href="#ico-wallet" /></svg>
        </div>
        <div class="metric-value">{{ amount(revenue.total_minor, true) }}</div>
        <div class="metric-foot">
          <span v-if="isFree">Your event is free</span>
          <template v-else
            ><span class="positive">{{ amount(revenue.this_week_minor, true) }}</span> this
            week</template
          >
        </div>
      </article>
      <article class="metric">
        <div class="metric-label">
          {{ isFree ? 'Your guests have registered for this week' : "You've sold this week"
          }}<svg class="icon" aria-hidden="true">
            <use href="#ico-ticket" />
          </svg>
        </div>
        <div class="metric-value">
          {{ number(sales.this_week_units) }} {{ bookingNoun(sales.this_week_units) }}
        </div>
        <div class="metric-foot">
          <span :class="trendPositive ? 'positive' : 'negative'">{{ bookingTrend }}</span>
        </div>
      </article>
      <article class="metric">
        <div class="metric-label">
          Your event page was viewed<img class="icon" :src="pngIconUrl('eye')" alt="" />
        </div>
        <div class="metric-value">
          {{ number(traffic.page_views) }} {{ traffic.page_views === 1 ? 'time' : 'times' }}
        </div>
        <div class="metric-foot">
          <template v-if="traffic.unique_visitors"
            ><span class="positive">{{ percent(traffic.conversion_percent) }}</span> of visitors
            {{ isFree ? 'registered' : 'bought tickets' }}</template
          >
          <template v-else>Your first recorded visit will show up here</template>
        </div>
      </article>
    </div>
  </section>
  <section id="sales" class="rh-overview-section" aria-label="Ticket sales charts">
    <div class="duo">
      <div class="weekly-sales-layout" :class="{ 'has-week-details': Boolean(detailWeek) }">
        <article class="panel panel-pad">
          <div
            class="panel-top overview-card-heading rh-card-heading rh-card-heading--inset rh-card-heading--stacked"
          >
            <div>
              <h3 id="weekly-sales-title">
                <AuthenticatedEmoji name="ticket" />{{
                  isFree ? 'When did your guests register?' : 'When did your guests buy tickets?'
                }}
              </h3>
            </div>
          </div>
          <p v-if="points.length" class="weekly-sales-summary">
            <strong>{{ number(chartTotal) }} {{ bookingNoun(chartTotal) }} {{ unitAction }}</strong>
            in {{ points.length }} {{ points.length === 1 ? 'week' : 'weeks' }}
          </p>
          <p v-if="points.length" class="weekly-sales-instruction">
            Tap any week to see its full stats.
          </p>
          <div v-if="points.length" class="weekly-sales-chart">
            <div class="weekly-sales-axis" aria-hidden="true">
              <span v-for="tick in chartTicks" :key="tick">{{ number(tick) }}</span>
            </div>
            <div
              ref="chartScroll"
              class="weekly-sales-plot-scroll"
              role="region"
              aria-labelledby="weekly-sales-title"
              tabindex="0"
            >
              <div
                class="weekly-sales-bars"
                :style="{
                  width: `${Math.max(1, points.length / 5) * 100}%`,
                  minWidth: `${Math.max(5, points.length) * 92}px`,
                  gridTemplateColumns: `repeat(${Math.max(5, points.length)}, minmax(0, 1fr))`,
                }"
              >
                <div class="weekly-sales-guides" aria-hidden="true">
                  <i v-for="tick in chartTicks" :key="tick" />
                </div>
                <svg
                  class="weekly-sales-line"
                  :viewBox="`0 0 ${Math.max(5, points.length) * 100} 180`"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <polyline
                    :points="weeklyLine"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.5"
                    vector-effect="non-scaling-stroke"
                  />
                </svg>
                <button
                  v-for="(point, index) in points"
                  :key="point.date"
                  type="button"
                  class="weekly-sales-column"
                  :class="{ 'is-selected': selectedWeek === point.date }"
                  :aria-pressed="selectedWeek === point.date"
                  :aria-label="`Week ${index + 1}, ${chartDate(point.date)} to ${chartDate(point.end_date)}: ${number(point.units_sold)} ${bookingNoun(point.units_sold)} ${unitAction}${point.date === currentWeek ? ', this week so far' : ''}`"
                  @click="openWeek(point)"
                >
                  <span class="weekly-sales-track" aria-hidden="true">
                    <span
                      class="weekly-sales-bar"
                      :class="{ 'is-zero': point.units_sold === 0 }"
                      :style="{ height: `${(point.units_sold / ceiling) * 100}%` }"
                    >
                      <span class="weekly-sales-count">{{ number(point.units_sold) }}</span>
                    </span>
                  </span>
                  <span class="weekly-sales-week">Week {{ index + 1 }}</span>
                  <span class="weekly-sales-dates">{{ chartWeekRange(point) }}</span>
                  <span class="weekly-sales-week-total"
                    >{{ number(point.units_sold) }} {{ bookingNoun(point.units_sold) }}
                    {{ unitAction }}</span
                  >
                  <span v-if="point.date === currentWeek" class="weekly-sales-period"
                    >This week</span
                  >
                </button>
              </div>
            </div>
          </div>
          <p v-if="!points.length" class="rh-note">
            {{
              isFree
                ? 'Your weekly registrations will appear here as guests register.'
                : 'Your weekly sales will appear here as guests buy tickets.'
            }}
          </p>
          <p v-else-if="chartTotal === 0" class="rh-note">
            {{ isFree ? 'No registrations in these weeks.' : 'No tickets sold in these weeks.' }}
          </p>
          <table class="rh-data-table rh-sr">
            <caption>
              {{
                isFree ? 'Your weekly registrations' : 'Your weekly ticket sales'
              }}
            </caption>
            <thead>
              <tr>
                <th>Week</th>
                <th>{{ isFree ? 'Places taken' : 'Tickets sold' }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="point in points" :key="point.date">
                <td>{{ chartDate(point.date) }} to {{ chartDate(point.end_date) }}</td>
                <td>{{ number(point.units_sold) }}</td>
              </tr>
            </tbody>
          </table>
          <p v-if="points.length > 5" class="weekly-sales-scroll-hint">
            Scroll to compare more weeks.
          </p>
          <p v-if="overview.sales_trend?.truncated" class="rh-note">
            Showing the most recent three years. The first week may be incomplete.
          </p>
        </article>
        <aside
          v-if="detailWeek"
          class="panel weekly-sales-details"
          aria-labelledby="week-detail-title"
          :aria-busy="weekLoading"
        >
          <button
            class="week-detail-close"
            type="button"
            aria-label="Close week details"
            @click="closeWeek"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              aria-hidden="true"
            >
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
          <div class="week-detail-body">
            <p id="week-detail-title" class="week-detail-range">
              Week {{ detailNumber
              }}<template v-if="detailPoint"> ({{ chartWeekRange(detailPoint, 'long') }})</template>
            </p>
            <p v-if="weekLoading" role="status">Getting this week’s sales…</p>
            <div v-else-if="weekError" role="alert">
              <p>{{ weekError }}</p>
              <button
                type="button"
                class="rh-button rh-button-outline"
                @click="detailPoint && openWeek(detailPoint)"
              >
                Try again
              </button>
            </div>
            <template v-else-if="weekDetails">
              <h4>{{ isFree ? 'Daily registrations' : 'Daily ticket sales' }}</h4>
              <dl class="week-detail-list">
                <div v-for="day in weekDetails.days" :key="day.date">
                  <dt>{{ dayName(day.date) }}</dt>
                  <dd>{{ number(day.units_sold) }} {{ bookingNoun(day.units_sold) }}</dd>
                </div>
              </dl>
              <h4>Top sharing links this week</h4>
              <dl class="week-detail-list">
                <div v-for="(source, index) in weekDetails.sources" :key="index">
                  <dt>{{ source.label }}</dt>
                  <dd>{{ number(source.units_sold) }} {{ bookingNoun(source.units_sold) }}</dd>
                </div>
              </dl>
              <p v-if="!weekDetails.sources.length">
                No sales from sharing links recorded this week.
              </p>
              <h4>Discount codes used this week</h4>
              <dl class="week-detail-list">
                <div v-for="discount in weekDetails.discounts" :key="discount.code">
                  <dt>
                    {{ discount.code }}<small v-if="discount.partner">{{ discount.partner }}</small>
                  </dt>
                  <dd>
                    {{ number(discount.orders) }} {{ discount.orders === 1 ? 'order' : 'orders' }}
                  </dd>
                </div>
              </dl>
              <p v-if="!weekDetails.discounts.length">No discount codes used this week.</p>
              <p class="rh-note">A sale can come through a sharing link and use a discount code.</p>
            </template>
          </div>
        </aside>
      </div>
      <WorkspaceWeeklySnapshot
        :points="points"
        :discounts-href="destination('share', { tab: 'discounts' })"
        :sharing-links-href="destination('share')"
        :selected-week="salesPeriod"
        :current-week="currentWeek"
        :details="periodDetails"
        :loading="periodLoading"
        :error="periodError"
        :is-free="isFree"
        :has-sharing-links="
          (overview.sources || []).some(
            (source) => !['direct', 'unattributed'].includes(source.source_code),
          )
        "
        @select="openSalesPeriod"
        @create-discount="navigate('promo', { screen: 'create-discount' })"
        @create-link="navigate('share')"
        @view-links="navigate('share')"
        @view-discounts="navigate('share', { journey: 'discounts' })"
      />
      <article id="ticket-types" class="panel">
        <div
          class="tier-head overview-card-heading overview-card-heading-flush rh-card-heading rh-card-heading--stacked"
        >
          <h3>
            <AuthenticatedEmoji name="ticket" />{{
              isFree
                ? 'Which places did your guests register for?'
                : 'Which tickets did your guests buy?'
            }}
          </h3>
        </div>
        <div v-for="(tier, i) in tiers" :key="tier.id" class="ticket-row">
          <div class="tier-label">
            <strong
              >{{ tier.name }}
              <span v-if="tier.sold_percent >= 80 && event.phase !== 'ended'" class="nx-chip">{{
                tier.sold_percent >= 100
                  ? isFree
                    ? 'All places taken'
                    : 'Sold out'
                  : isFree
                    ? 'Few places left'
                    : 'Few tickets left'
              }}</span></strong
            ><b>{{ percent(tier.sold_percent) }} {{ unitAction }}</b>
          </div>
          <div class="tier-meta">
            <template v-if="event.phase === 'ended'"
              >{{ number(tier.sold_units) }} {{ unitAction
              }}<template v-if="tier.effective_capacity_units != null">
                out of {{ number(tier.effective_capacity_units) }}
                {{
                  isFree
                    ? bookingNoun(tier.effective_capacity_units)
                    : unitNoun(tier, tier.effective_capacity_units)
                }}</template
              ></template
            >
            <template v-else
              >{{ number(tier.sold_units) }} {{ unitAction }} · {{ number(tier.available_units) }}
              {{
                isFree ? bookingNoun(tier.available_units) : unitNoun(tier, tier.available_units)
              }}
              left</template
            >
          </div>
          <div
            class="bar"
            :class="{ general: i === 1, vip: i === 2 }"
            role="progressbar"
            :aria-label="`${tier.name} ${unitAction}`"
            :aria-valuenow="Math.min(100, Math.max(0, tier.sold_percent || 0))"
            aria-valuemin="0"
            aria-valuemax="100"
          >
            <span :style="{ width: progress(tier.sold_percent) }" />
          </div>
        </div>
        <p v-if="!tiers.length" class="workspace-empty">
          Your ticket types will appear here once they're set up.
        </p>
        <div v-if="hasBookings" class="tier-footer">
          <a
            class="rh-row-button"
            :href="destination('attendees')"
            @click="followOverviewLink($event, 'attendees')"
          >
            {{ isFree ? 'See who registered' : 'See who bought tickets' }}
          </a>
        </div>
      </article>
    </div>
  </section>
  <section id="audience" class="rh-overview-section" aria-label="Buyer sources">
    <div class="audience-grid">
      <article id="channels" class="panel panel-pad">
        <div
          class="panel-top overview-card-heading rh-card-heading rh-card-heading--inset rh-card-heading--stacked"
        >
          <div>
            <h3>
              <AuthenticatedEmoji name="link" />{{
                isFree ? 'Where your registrations came from' : 'Where your ticket sales came from'
              }}
            </h3>
            <p class="panel-sub">
              {{
                sources.length
                  ? isFree
                    ? 'Percentages show each link’s share of people who registered.'
                    : 'Percentages show each link’s share of your ticket buyers.'
                  : isFree
                    ? 'See where registrations come from when guests use your links.'
                    : 'See where your ticket sales come from when guests use your links.'
              }}
            </p>
          </div>
        </div>
        <div class="channel-list">
          <div v-for="source in sources" :key="source.source_code" class="channel-row">
            <div>
              <div class="ch-name">{{ sourceLabel(source) }}</div>
              <div class="ch-sub">
                {{ number(source.buyers) }}
                {{ source.buyers === 1 ? 'person' : 'people' }}
                {{ isFree ? 'registered' : 'bought tickets' }} through this link ·
                {{ number(source.unique_visitors) }}
                {{ source.unique_visitors === 1 ? 'visitor' : 'visitors' }}
              </div>
            </div>
            <b>{{ percent(source.buyer_share_percent) }}</b>
            <div class="ch-track">
              <span :style="{ width: progress(source.buyer_share_percent) }" />
            </div>
          </div>
          <p v-if="!sources.length" class="rh-note">
            {{
              isFree
                ? 'No registrations are linked to your sharing links yet.'
                : 'No ticket sales are linked to your sharing links yet.'
            }}
            Use a separate link for each app to see where guests come from.
          </p>
        </div>
      </article>
      <article class="panel panel-pad">
        <div
          class="overview-card-heading rh-card-heading rh-card-heading--inset rh-card-heading--stacked"
        >
          <h3>
            <AuthenticatedEmoji name="ticket" />{{
              isFree ? 'From visiting to registering' : 'From visiting to buying tickets'
            }}
          </h3>
          <p class="panel-sub">
            {{
              isFree
                ? 'See how many recorded visitors registered for your event.'
                : 'See how many recorded visitors bought tickets.'
            }}
          </p>
        </div>
        <div class="conversion">
          <strong>{{ percent(traffic.conversion_percent) }}</strong
          ><span>{{ conversionMessage }}</span>
        </div>
        <div class="funnel">
          <div class="funnel-step">
            <span>Visitors to your page</span><b>{{ number(traffic.unique_visitors) }}</b>
          </div>
          <div class="funnel-step">
            <span>{{ isFree ? 'Visitors who registered' : 'Visitors who bought tickets' }}</span
            ><b>{{ number(traffic.converted_visitors) }}</b>
          </div>
          <div class="funnel-step">
            <span>Recorded page views</span><b>{{ number(traffic.page_views) }}</b>
          </div>
        </div>
        <div class="audience-note">
          We count visitors by browser and record at most one page view per browser each hour.
          Someone using another device may be counted again.
        </div>
      </article>
    </div>
  </section>
  <section id="insights" class="section-slim rh-overview-section">
    <div class="section-title">
      <div>
        <h2>
          <AuthenticatedEmoji name="ticket" />{{
            isFree ? 'A little about your registrations' : 'A little about your ticket buyers'
          }}
        </h2>
      </div>
    </div>
    <div class="mini-grid">
      <article class="mini-item">
        <div class="small-label">
          {{ isFree ? 'Your ticket charges' : 'On average, each buyer spent' }}
        </div>
        <strong>{{ isFree ? 'Free' : amount(overview.buyers?.average_spend_minor) }}</strong>
        <p>{{ averageNote }}</p>
      </article>
      <article class="mini-item">
        <div class="small-label">
          {{
            overview.sales_trend?.truncated
              ? isFree
                ? 'Most places taken in one day, over the last three years'
                : 'Most tickets sold in one day, over the last three years'
              : isFree
                ? 'Your guests registered for the most places on'
                : 'You sold the most tickets on'
          }}
        </div>
        <strong>{{
          overview.best_sales_day?.overall?.units_sold > 0
            ? overview.best_sales_day.overall.label
            : isFree
              ? 'No registrations yet'
              : 'No ticket sales yet'
        }}</strong>
        <p>
          {{
            overview.best_sales_day?.overall?.units_sold
              ? `${number(overview.best_sales_day.overall.units_sold)} ${bookingNoun(overview.best_sales_day.overall.units_sold)} ${unitAction} that day`
              : isFree
                ? 'Your busiest day will appear as guests register.'
                : 'Your busiest day will appear as guests buy tickets.'
          }}
        </p>
      </article>
      <article class="mini-item">
        <div class="small-label">
          {{ isFree ? 'Most registrations happened between' : 'Most purchases happened between' }}
        </div>
        <strong>{{
          overview.peak_buying_time?.label || (isFree ? 'No registrations yet' : 'No purchases yet')
        }}</strong>
        <p>
          {{
            overview.peak_buying_time?.label
              ? overview.sales_trend?.truncated
                ? 'Local time at your event, over the last three years'
                : 'Local time at your event'
              : isFree
                ? 'Registration times will appear as guests register.'
                : 'Purchase times will appear as guests buy tickets.'
          }}
        </p>
      </article>
    </div>
  </section>
</template>

<style scoped>
/* Keep overview header bands compact and understated. */
#app .event-workspace .content .rh-overview-section .section-title h2,
#app .event-workspace .content .rh-overview-section .rh-card-heading h3 {
  display: flex;
  align-items: center;
  gap: var(--ds-space-8);
  min-height: var(--overview-heading-row-height);
  color: var(--ds-color-action) !important;
  font-family: var(--ds-font-heading) !important;
  font-size: var(--ds-size-h3) !important;
  font-weight: var(--ds-weight-medium) !important;
  line-height: 1.3 !important;
  letter-spacing: -0.35px !important;
  margin: 0 !important;
  padding: 0 !important;
}
#app .event-workspace .content .rh-overview-section {
  --overview-card-padding: var(--ds-space-24);
  --overview-heading-row-height: 39px;
  --overview-stroke: color-mix(in srgb, var(--ds-color-border) 75%, transparent);
}
#app
  .event-workspace
  .content
  .rh-overview-section
  :is(.panel, .metric, .mini-item, .ticket-row, .tier-footer) {
  border-color: var(--overview-stroke);
}
#app .event-workspace .content :is(#rh-overview-glance, #insights) {
  padding: var(--ds-space-24) var(--overview-card-padding);
  border: 1px solid var(--overview-stroke);
  border-radius: var(--ds-radius-card);
  background: var(--ds-color-surface);
  box-sizing: border-box;
}
#app .event-workspace .content #rh-overview-glance .glance-heading {
  margin: 0 0 var(--ds-space-16) !important;
  align-items: center;
}
#app .event-workspace .content .rh-overview-section .panel-pad {
  --rh-card-heading-inset: var(--overview-card-padding);
  padding-inline: var(--overview-card-padding) !important;
}
#app .event-workspace .content .rh-overview-section .overview-card-heading-flush {
  padding-inline: var(--overview-card-padding) !important;
}
#app .event-workspace .content #insights .section-title {
  margin: 0 0 var(--ds-space-16) !important;
}
#app .event-workspace .content #insights .mini-grid {
  margin: 0;
  border: 0;
  box-shadow: none;
  background: transparent;
}
#app .event-workspace .content #rh-overview-glance .metrics-surface {
  margin: 0 !important;
  border: 0;
  border-radius: 0;
  box-shadow: none;
  background: transparent;
}
#app .event-workspace .content .rh-overview-section .rh-card-heading,
#app .event-workspace .content .rh-overview-section .section-title {
  padding-block: var(--ds-space-12) !important;
  padding-inline: var(--overview-card-padding) !important;
  background: linear-gradient(110deg, rgb(241 242 244 / 10%) 0%, rgb(232 234 238 / 10%) 100%);
  border-bottom: 1px solid var(--overview-stroke);
  box-sizing: border-box;
}
#app .event-workspace .content .rh-overview-section .rh-card-heading {
  --rh-card-heading-after: var(--ds-space-24);
  border-radius: var(--ds-radius-card) var(--ds-radius-card) 0 0;
}
#app .event-workspace .content :is(#rh-overview-glance, #insights) > .section-title {
  margin: 0 calc(-1 * var(--overview-card-padding)) var(--ds-space-24) !important;
  padding-inline: var(--overview-card-padding) !important;
  border-radius: var(--ds-radius-card) var(--ds-radius-card) 0 0;
  width: auto;
}
#app .event-workspace .content .rh-overview-section .weekly-sales-summary {
  margin-top: 0;
}
@media (max-width: 760px) {
  #app .event-workspace .content .rh-overview-section {
    --overview-card-padding: var(--ds-space-16);
  }
}
#app .event-workspace #ticket-types :is(.ticket-row, .tier-footer) {
  padding-inline: var(--overview-card-padding);
}
.event-workspace #insights .small-label {
  text-transform: none;
  letter-spacing: normal;
  font-weight: 500;
}
/* Preserve the banner geometry; give the event details a calm, readable surface. */
.event-workspace #event-preview.event-hero {
  --hero-muted: #d0d1d8;
  background: #191b1e;
}
.event-workspace #event-preview::before {
  left: auto;
  width: 56%;
  background-image: none;
}
.event-workspace #event-preview.has-event-cover::before {
  background-image: var(--event-cover);
}
.event-workspace #event-preview::after {
  background: linear-gradient(90deg, #191b1e 0%, #191b1e 40%, #191b1ee8 57%, #191b1e70 100%);
}
.event-workspace #event-preview .status {
  margin-bottom: 8px;
  padding: 4px 10px;
  border-color: #ffffff30;
  background: #191b1ebf;
}
.event-workspace #event-preview .dot {
  background: #d0d1d8;
}
.event-workspace #event-preview[data-phase='upcoming'] .dot {
  background: #ef91b8;
}
.event-workspace #event-preview[data-phase='live'] .dot {
  background: #9ce4bb;
}
.event-workspace #event-preview .hero-meta {
  gap: 6px;
}
.event-workspace #event-preview .hero-meta span {
  overflow-wrap: anywhere;
}
.event-workspace #event-preview .hero-countdown {
  gap: 12px;
  padding: 20px 0 20px 24px;
  border-left-color: #ffffff40;
}
.event-workspace #event-preview .hero-countdown::before {
  width: 32px;
  margin-bottom: 0;
  background: #ef91b8;
}
.event-workspace #event-preview .hero-countdown strong {
  font-size: 32px;
  overflow-wrap: anywhere;
}
.event-workspace #event-preview .hero-actions .btn:focus-visible {
  outline: 2px solid #fff;
  outline-offset: 4px;
}
@media (max-width: 760px) {
  .event-workspace #event-preview::before {
    width: 100%;
  }
  .event-workspace #event-preview::after {
    background:
      linear-gradient(90deg, #191b1ef5, #191b1ec9), linear-gradient(0deg, #191b1e, transparent);
  }
  .event-workspace #event-preview .hero-countdown {
    padding: 16px 0 0;
    gap: 8px;
  }
  .event-workspace #event-preview .hero-countdown strong {
    font-size: 24px;
  }
}
.weekly-sales-summary {
  margin: var(--ds-space-24) 0 0;
  color: var(--ds-color-text-secondary);
  font-size: var(--ds-size-body);
  line-height: 1.6;
}
.weekly-sales-summary strong {
  color: var(--ds-color-text);
  font-weight: var(--ds-weight-semibold);
}
.weekly-sales-chart {
  display: grid;
  grid-template-columns: 36px minmax(0, 1fr);
  margin-top: var(--ds-space-16);
  padding: 3px;
}
.weekly-sales-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--ds-space-24);
  align-items: start;
}
#app .event-workspace .content .weekly-sales-layout > .weekly-sales-details {
  --ds-color-text: var(--ds-color-on-action);
  --ds-color-text-secondary: #c3c7ce;
  --overview-stroke: rgb(255 255 255 / 16%);
  background: var(--ds-color-action-hover);
  color: var(--ds-color-text);
  border-color: var(--overview-stroke);
}
#app .event-workspace .content .weekly-sales-layout .week-detail-body :is(p, h4) {
  color: var(--ds-color-text);
}
.weekly-sales-instruction {
  color: var(--ds-color-text-secondary);
  font-size: var(--ds-size-small);
  margin-top: var(--ds-space-8);
}
.weekly-sales-week-total {
  margin-top: 2px;
  color: var(--ds-color-text);
  font-size: var(--ds-size-small);
  line-height: 1.3;
}
.weekly-sales-layout > .panel {
  min-width: 0;
}
.weekly-sales-layout.has-week-details {
  grid-template-columns: minmax(0, 2fr) minmax(260px, 1fr);
}
.weekly-sales-details {
  position: relative;
}
.week-detail-body {
  padding: var(--ds-space-24) var(--overview-card-padding);
}
.week-detail-range {
  padding-right: var(--ds-space-24);
  color: var(--ds-color-text-secondary);
}
.week-detail-list {
  margin: 0 0 var(--ds-space-16);
}
.week-detail-list > div {
  display: flex;
  justify-content: space-between;
  gap: var(--ds-space-12);
  padding-block: var(--ds-space-8);
  border-bottom: 1px solid var(--overview-stroke);
}
.week-detail-list dd {
  margin: 0;
  white-space: nowrap;
  font-weight: var(--ds-weight-semibold);
}
.week-detail-list dt {
  min-width: 0;
  overflow-wrap: anywhere;
}
.week-detail-list small {
  display: block;
  color: var(--ds-color-text-secondary);
}
.week-detail-close {
  position: absolute;
  top: 16px;
  right: 8px;
  display: grid;
  place-items: center;
  min-width: 32px;
  min-height: 32px;
  flex: none;
  border: 0;
  background: transparent;
  color: var(--ds-color-text);
  cursor: pointer;
}
.week-detail-close:focus-visible {
  outline: 2px solid var(--ds-color-brand);
  outline-offset: 2px;
}
@media (max-width: 980px) {
  .weekly-sales-layout.has-week-details {
    grid-template-columns: minmax(0, 1fr);
  }
}
#app .event-workspace .content #sales .duo {
  grid-template-columns: minmax(0, 1fr);
  gap: var(--rh-auth-section-gap);
}
.weekly-sales-plot-scroll {
  overflow-x: auto;
  overscroll-behavior-inline: contain;
  scrollbar-width: thin;
  min-width: 0;
}
.weekly-sales-axis {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  height: 240px;
  margin-top: 40px;
  padding-right: 8px;
  border-right: 1px solid var(--overview-stroke);
  color: var(--ds-color-text-secondary);
  font-size: var(--ds-size-small);
  text-align: right;
}
.weekly-sales-axis span {
  line-height: 0;
}
.weekly-sales-guides,
.weekly-sales-line {
  position: absolute;
  top: 40px;
  left: 0;
  width: 100%;
  height: 240px;
  pointer-events: none;
}
.weekly-sales-guides {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}
.weekly-sales-guides i {
  border-top: 1px solid var(--overview-stroke);
}
.weekly-sales-line {
  z-index: 1;
  overflow: visible;
  color: var(--ds-color-brand);
}
.weekly-sales-bars {
  position: relative;
  display: grid;
  gap: 0;
}
.weekly-sales-column {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  min-width: 0;
  padding: 40px 4px 8px;
  border: 0;
  border-radius: var(--ds-radius-control);
  background: transparent;
  color: var(--ds-color-text);
  font: inherit;
  text-align: center;
  cursor: pointer;
  transition: background-color 120ms ease;
}
.weekly-sales-column:hover {
  background: var(--ds-color-surface-subtle);
}
.weekly-sales-column.is-selected {
  --ds-color-text: #343b46;
  --ds-color-text-secondary: #59616d;
  color: var(--ds-color-text);
  background: linear-gradient(110deg, #f1f2f4 0%, #e8eaee 100%);
}
.weekly-sales-column:focus-visible,
.weekly-sales-plot-scroll:focus-visible {
  outline: 2px solid var(--ds-color-brand);
  outline-offset: 1px;
}
.weekly-sales-track {
  display: flex;
  align-items: flex-end;
  justify-content: center;
  height: 240px;
  border-bottom: 1px solid var(--ds-color-border);
}
.weekly-sales-bar {
  position: relative;
  display: block;
  width: min(100%, 28px);
  border-radius: 6px 6px 0 0;
  background: color-mix(in srgb, var(--ds-color-brand) 65%, white);
  transition:
    height 220ms ease,
    background-color 120ms ease;
}
.is-selected .weekly-sales-bar {
  background: var(--ds-color-brand);
}
.weekly-sales-bar.is-zero {
  width: 24px;
  min-height: 2px;
  background: var(--ds-color-border-control);
}
.weekly-sales-count {
  position: absolute;
  bottom: calc(100% + 8px);
  left: 50%;
  transform: translateX(-50%);
  font-size: var(--ds-size-h4);
  font-weight: var(--ds-weight-semibold);
  line-height: 1.2;
}
.weekly-sales-week {
  margin-top: var(--ds-space-8);
  font-size: var(--ds-size-body);
  font-weight: var(--ds-weight-semibold);
  line-height: 1.3;
}
.weekly-sales-dates {
  margin-top: 2px;
  font-size: 11px;
  color: var(--ds-color-text-secondary);
  font-weight: var(--ds-weight-regular);
  line-height: 1.5;
}
.weekly-sales-period {
  margin-top: 4px;
  color: var(--ds-color-brand);
  font-size: 11px;
  line-height: 1.5;
}
.weekly-sales-scroll-hint {
  color: var(--ds-color-text-secondary);
  font-size: var(--ds-size-small);
}
@media (prefers-reduced-motion: reduce) {
  .weekly-sales-column,
  .weekly-sales-bar {
    transition: none;
  }
}
</style>
