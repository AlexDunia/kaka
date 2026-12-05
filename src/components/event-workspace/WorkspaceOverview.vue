<script setup>
import MoneyAmount from '@/components/MoneyAmount.vue'
import AuthenticatedEmoji from '@/components/AuthenticatedEmoji.vue'
import { pngIconUrl } from '@/constants/pngIcons'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { getDashboardSalesWeek } from '@/services/dashboardService'
import WorkspaceWeeklySnapshot from './WorkspaceWeeklySnapshot.vue'
import {
  formatMoneyMinor as money,
  formatNumber as number,
  formatPercent as percent,
  unitNoun,
} from '@/utils/dashboardFormat'

import {
  clampPercent,
  daysUntilEvent,
  leadingBuyerSources,
  overviewEventDate,
  weeklySales,
} from './overviewModel'
const props = defineProps({ overview: { type: Object, required: true } })
const emit = defineEmits(['navigate', 'public', 'edit'])
let mounted = false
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
watch(
  () => props.overview.event?.id,
  () => {
    periodRequest?.abort()
    periodRequest = null
    periodDetails.value = null
    periodError.value = ''
    salesPeriod.value = currentWeek.value || 'all'
    if (mounted) void openSalesPeriod(currentWeek.value || 'all')
  },
)
onBeforeUnmount(() => {
  periodRequest?.abort()
})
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
  if (event.value.phase === 'ended') return ''
  const statuses = {
    highest: isFree.value
      ? 'This is your highest registration week.'
      : 'This is your highest-selling week.',
    tied_highest: isFree.value
      ? 'This week matches your highest registration week.'
      : 'This week matches your highest-selling week.',
    higher: 'This week is higher than last week.',
    lower: 'Lower than last week.',
    same: 'This week is level with last week.',
    first_sales: isFree.value
      ? 'Your first registrations are this week.'
      : 'Your first sales are this week.',
    no_sales: isFree.value
      ? 'Your first registration is still to come.'
      : 'Your first sale is still to come.',
  }
  return statuses[sales.value.week_status] || 'Weekly status is not available.'
})
const ticketSummary = computed(() => {
  const { units_sold: sold, capacity_units: capacity } = sales.value
  if (sold != null && capacity != null)
    return isFree.value
      ? `Your guests have registered for ${number(sold)} ${bookingNoun(sold)} out of ${number(capacity)} ${bookingNoun(capacity)}`
      : `You've sold ${number(sold)} ${bookingNoun(sold)} out of ${number(capacity)} ${bookingNoun(capacity)}`
  return isFree.value ? 'Place capacity is not available.' : 'Ticket capacity is not available.'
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
const amount = (value) => money(value, revenue.value.currency || 'NGN', { fractionDigits: 2 })
const points = computed(() => weeklySales(props.overview.sales_trend?.all || []))
onMounted(() => {
  mounted = true
  void openSalesPeriod(currentWeek.value || 'all')
})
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
const availabilityNote = computed(() => {
  if (event.value.phase === 'ended') return 'Your event has ended.'
  if (event.value.phase === 'draft') return 'Available when you publish your event.'
  if (sales.value.reserved_units > 0)
    return `${number(sales.value.reserved_units)} ${bookingNoun(sales.value.reserved_units)} ${sales.value.reserved_units === 1 ? 'is' : 'are'} reserved.`
  if (sales.value.available_units === 0)
    return isFree.value
      ? 'No places are available right now.'
      : 'No tickets are available right now.'
  if (sales.value.available_units == null) return 'Check your ticket types for availability.'
  return isFree.value ? 'Guests can still register.' : 'Available for guests to buy.'
})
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
  <section
    id="rh-overview-glance"
    class="rh-overview-section overview-section-card"
    aria-labelledby="glance-title"
  >
    <div class="section-title glance-heading overview-section-card-heading">
      <div>
        <h2 id="glance-title">
          <AuthenticatedEmoji name="chart" />{{
            event.phase === 'ended' ? "Here's how your event did" : "Here's how your event is doing"
          }}
        </h2>
      </div>
    </div>
    <div class="metrics-surface overview-section-card-body">
      <article class="metric overview-summary-card">
        <div class="metric-label">
          {{ isFree ? 'Places your guests registered for' : "Tickets you've sold"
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
      <article class="metric revenue-metric overview-summary-card">
        <div class="metric-label">
          {{ isFree ? 'Your ticket charges' : "Money you've made"
          }}<svg class="icon" aria-hidden="true"><use href="#ico-wallet" /></svg>
        </div>
        <div class="metric-value metric-value--money">
          <MoneyAmount :text="amount(isFree ? revenue.total_minor : revenue.this_week_minor)" fit />
        </div>
        <div class="metric-foot">
          <span v-if="isFree">Your event is free</span>
          <template v-else>This week</template>
        </div>
      </article>
      <article class="metric overview-summary-card">
        <div class="metric-label">
          {{ isFree ? 'Places still available' : 'Tickets you have left'
          }}<svg class="icon" aria-hidden="true"><use href="#ico-ticket" /></svg>
        </div>
        <div class="metric-value">
          {{
            sales.available_units == null
              ? 'Not available'
              : `${number(sales.available_units)} ${bookingNoun(sales.available_units)}`
          }}
        </div>
        <div class="metric-foot">
          <span>{{ availabilityNote }}</span>
        </div>
      </article>
      <article class="metric overview-summary-card">
        <div class="metric-label">
          Times your event page was viewed<img class="icon" :src="pngIconUrl('eye')" alt="" />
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
      <WorkspaceWeeklySnapshot
        :points="points"
        :discounts-href="destination('share', { tab: 'discounts' })"
        :create-discount-href="
          destination('share', { tab: 'discounts', screen: 'create-discount' })
        "
        :sharing-links-href="destination('share')"
        :selected-week="salesPeriod"
        :current-week="currentWeek"
        :weekly-status="bookingTrend"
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
        <div class="overview-ticket-list">
          <div v-for="tier in tiers" :key="tier.id" class="ticket-row">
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
              role="progressbar"
              :aria-label="`${tier.name} ${unitAction}`"
              :aria-valuenow="Math.min(100, Math.max(0, tier.sold_percent || 0))"
              aria-valuemin="0"
              aria-valuemax="100"
            >
              <span :style="{ width: progress(tier.sold_percent) }" />
            </div>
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
        <strong
          ><MoneyAmount :text="isFree ? 'Free' : amount(overview.buyers?.average_spend_minor)" fit
        /></strong>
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
  color: var(--ds-color-text) !important;
  font-family: var(--ds-font-heading) !important;
  font-size: var(--ds-size-h3) !important;
  font-weight: var(--ds-weight-semibold) !important;
  line-height: 1.25 !important;
  letter-spacing: -0.025em !important;
  margin: 0 !important;
  padding: 0 !important;
}
#app .event-workspace .content .rh-overview-section {
  --overview-card-padding: var(--ds-rhythm-card-padding);
  --overview-heading-row-height: 39px;
  --overview-stroke: var(--ds-color-border-card);
}
#app
  .event-workspace
  .content
  .rh-overview-section
  :is(.panel, .metric, .mini-item, .ticket-row, .tier-footer) {
  border-color: var(--overview-stroke);
}
#app .event-workspace .content #insights {
  padding: var(--overview-card-padding);
  border: 1px solid var(--overview-stroke);
  box-shadow: var(--ds-shadow-card);
  border-radius: var(--ds-radius-card);
  background: var(--ds-color-surface);
  box-sizing: border-box;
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
#app .event-workspace .content #insights > .section-title {
  margin: 0 0 var(--ds-space-24) !important;
  padding-inline: var(--overview-card-padding) !important;
  border-radius: var(--ds-radius-card) var(--ds-radius-card) 0 0;
  width: 100%;
  max-width: 100%;
}
@media (max-width: 760px) {
  #app .event-workspace .content .rh-overview-section {
    --overview-card-padding: var(--ds-rhythm-card-padding-mobile);
    --ds-size-h2: var(--ds-size-public-h2-mobile);
    --ds-size-h3: var(--ds-size-public-h3-mobile);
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
#app .event-workspace .content .rh-overview-section .section-title h2 {
  font-size: var(--ds-size-h2) !important;
}
#app .event-workspace .content .rh-overview-section .panel:not(.snapshot-metric),
#app .event-workspace .content #insights .mini-item {
  border-color: var(--ds-color-border-card);
  border-radius: var(--ds-radius-card);
  background: var(--ds-color-surface);
  box-shadow: var(--ds-shadow-card);
}
#app .event-workspace .content #insights .mini-item {
  padding: var(--overview-card-padding);
}
#app
  .event-workspace
  .content
  .rh-overview-section
  :is(.metric-label, .metric-foot, .ch-sub, .tier-meta, .small-label) {
  color: var(--ds-color-text-secondary);
  font-size: var(--ds-size-small);
  font-weight: var(--ds-weight-regular);
  line-height: 1.5;
  letter-spacing: normal;
  text-transform: none;
}
#app .event-workspace .content .rh-overview-section :is(.ch-name, .tier-label > strong) {
  color: var(--ds-color-text);
  font-size: var(--ds-size-body);
  font-weight: var(--ds-weight-medium);
}
/* Preserve the banner geometry; give the event details a calm, readable surface. */
.event-workspace #event-preview.event-hero {
  --hero-ink: var(--ds-color-text);
  --hero-muted: var(--ds-color-text-secondary);
  background: linear-gradient(110deg, rgb(241 242 244) 0%, rgb(232 234 238) 100%);
}
.event-workspace #event-preview::before {
  left: auto;
  width: 50%;
  background-image: none;
}
.event-workspace #event-preview.has-event-cover::before {
  background-image: var(--event-cover);
}
/* The glass finish stays within the plain half, clear of the event picture. */
.event-workspace #event-preview::after {
  content: '';
  display: block;
  inset: 0 auto 0 0;
  width: 50%;
  border-radius: var(--ds-radius-overlay) 0 0 var(--ds-radius-overlay);
  background: linear-gradient(135deg, rgb(255 255 255 / 18%), rgb(255 255 255 / 2%));
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 70%),
    inset 1px 0 0 rgb(255 255 255 / 40%),
    inset 0 -1px 0 rgb(24 32 48 / 3%),
    inset -2px 0 8px rgb(24 32 48 / 2%);
}
.event-workspace #event-preview .status {
  margin-bottom: 8px;
  padding: 4px 10px;
  border-color: var(--ds-color-border-control);
  background: var(--ds-color-surface);
  color: var(--hero-ink);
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
.event-workspace
  #event-preview
  :is(#event-name, .hero-meta span, .hero-countdown strong, .hero-countdown span, .status) {
  color: var(--hero-ink);
  -webkit-text-stroke: 0;
  text-shadow: none;
}
#app .event-workspace #event-preview .event-hero-top {
  row-gap: var(--ds-space-24);
}
#app
  .event-workspace
  #event-preview
  :is(.event-title-line, #event-name, .hero-meta, .hero-actions) {
  margin-block: 0 !important;
}
#app .event-workspace #event-preview .hero-meta {
  gap: 6px;
}
.event-workspace #event-preview .hero-meta span {
  overflow-wrap: anywhere;
}
.event-workspace #event-preview .hero-countdown {
  gap: 12px;
  padding: 20px 0 20px 24px;
  border-left-color: var(--ds-color-border-control);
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
.event-workspace #event-preview .btn-dark {
  background: #202125;
  border-color: #202125;
}
.event-workspace #event-preview .btn-dark:hover {
  background: var(--ds-color-logo-pink);
  border-color: var(--ds-color-logo-pink);
  color: var(--ds-color-logo-ink);
}
.event-workspace #event-preview .btn-quiet {
  color: var(--hero-ink);
  border: 1px solid color-mix(in srgb, var(--ds-color-text) 8%, transparent);
  background: var(--ds-color-surface);
}
.event-workspace #event-preview .btn-quiet:hover {
  border-color: color-mix(in srgb, var(--ds-color-text) 12%, transparent);
  background: var(--ds-color-surface-subtle);
}
.event-workspace #event-preview .hero-actions .btn:focus-visible {
  outline: 2px solid var(--ds-color-brand);
  outline-offset: 4px;
}
@media (max-width: 760px) {
  .event-workspace #event-preview .hero-countdown {
    padding: 16px 0 0;
    gap: 8px;
  }
  .event-workspace #event-preview .hero-countdown strong {
    font-size: 24px;
  }
}
/* Keep the event identity in the same quiet glass material as its Overview cards. */
#app .event-workspace .content #event-preview.event-hero {
  background: var(--overview-card-surface);
  border: 1px solid var(--overview-card-stroke);
  border-radius: var(--ds-radius-card);
  box-shadow: var(--overview-card-shadow);
}
#app .event-workspace .content #event-preview::after {
  display: none;
}
#app .event-workspace .content #event-preview::before {
  inset: var(--ds-space-16) var(--ds-space-16) var(--ds-space-16) auto;
  width: calc(40% - var(--ds-space-16));
  height: auto;
  border-radius: var(--ds-radius-card);
  background-position: center;
}
#app .event-workspace .content #event-preview .event-hero-main {
  width: 60%;
  min-height: 320px;
  margin: 0;
  padding: var(--ds-space-32) var(--overview-card-padding);
}
#app .event-workspace .content #event-preview:not(.has-event-cover) .event-hero-main {
  width: 100%;
}
#app .event-workspace .content #event-preview .event-hero-top {
  grid-template-columns: minmax(0, 1fr);
  row-gap: var(--ds-space-20);
}
#app .event-workspace .content #event-preview .status {
  margin: 0;
  border-color: var(--overview-card-stroke);
  background: var(--overview-heading-surface);
}
#app .event-workspace .content #event-preview .hero-meta span {
  color: var(--ds-color-text-secondary);
}
#app .event-workspace .content #event-preview .hero-countdown {
  grid-column: 1;
  grid-row: 5;
  flex-direction: row;
  align-items: baseline;
  justify-content: flex-start;
  gap: var(--ds-space-8);
  margin: 0;
  padding: var(--ds-space-16) 0 0;
  border: 0;
  border-top: 1px solid var(--overview-card-stroke);
}
#app .event-workspace .content #event-preview .hero-countdown::before {
  display: none;
}
#app .event-workspace .content #event-preview .hero-countdown strong {
  font-size: var(--ds-size-metric);
  font-weight: var(--ds-weight-medium);
}
#app .event-workspace .content #event-preview .btn-quiet {
  background: var(--overview-heading-surface);
  border-color: var(--overview-card-stroke);
}
@media (max-width: 760px) {
  #app .event-workspace .content #event-preview .event-hero-main {
    width: 100%;
    min-height: 0;
    padding: var(--ds-space-24) var(--overview-card-padding);
  }
  #app .event-workspace .content #event-preview.has-event-cover::before {
    display: block;
    position: relative;
    inset: auto;
    width: auto;
    height: 180px;
    margin: var(--ds-space-16) var(--ds-space-16) 0;
  }
}
#app .event-workspace .content #sales .duo {
  grid-template-columns: minmax(0, 1fr);
  gap: var(--rh-auth-section-gap);
}
#app .event-workspace .content #rh-overview-glance {
  min-width: 0;
  box-sizing: border-box;
}
#app .event-workspace .content #rh-overview-glance .metrics-surface {
  min-width: 0;
  max-width: 100%;
  overflow: visible;
}
#app .event-workspace .content #rh-overview-glance .metrics-surface > .overview-summary-card {
  min-width: 0;
  box-sizing: border-box;
}
#app
  .event-workspace
  .content
  #rh-overview-glance
  .overview-summary-card
  :is(.metric-label, .metric-value, .metric-foot) {
  min-width: 0;
  max-width: 100%;
  white-space: normal;
  overflow-wrap: anywhere;
}
/* Align each narrative row across cards, including labels that wrap. */
#app .event-workspace .content #rh-overview-glance .metrics-surface,
#app .event-workspace .content #insights .mini-grid {
  row-gap: var(--rh-card-content-gap, var(--ds-space-8));
  align-items: stretch;
}
#app .event-workspace .content #rh-overview-glance .overview-summary-card,
#app .event-workspace .content #insights .mini-item {
  display: grid;
  align-content: start;
  row-gap: var(--rh-card-content-gap, var(--ds-space-8));
  grid-template-rows: auto auto auto;
}
#app .event-workspace .content #rh-overview-glance .overview-summary-card > *,
#app .event-workspace .content #insights .mini-item > * {
  margin-block: 0 !important;
  min-width: 0;
}
#app .event-workspace .content #rh-overview-glance .metric-label {
  align-self: end;
  align-items: start;
  line-height: 1.5;
}
#app .event-workspace .content #insights .mini-item > .small-label {
  align-self: end;
}
#app .event-workspace .content #rh-overview-glance .metric-value,
#app .event-workspace .content #insights .mini-item > strong {
  align-self: start;
  line-height: 1.25;
}
@supports (grid-template-rows: subgrid) {
  #app .event-workspace .content #rh-overview-glance .overview-summary-card {
    grid-row: span 4;
    grid-template-rows: subgrid;
  }
  #app .event-workspace .content #insights .mini-item {
    grid-row: span 3;
    grid-template-rows: subgrid;
  }
}
#app .event-workspace .content #ticket-types .tier-meta,
#app .event-workspace .content #channels .ch-sub {
  margin-block: var(--ds-space-8) 0;
}
#app .event-workspace .content #ticket-types .ticket-row .bar,
#app .event-workspace .content #channels .ch-track {
  margin-top: var(--ds-space-16);
}
#app .event-workspace .content #audience .conversion {
  margin-top: 0;
  gap: var(--ds-space-8);
}
#app .event-workspace .content #audience :is(.funnel, .audience-note) {
  margin-top: var(--ds-space-24);
}

/* Separate the summary cards from their heading and keep room below. */
#app .event-workspace .content #rh-overview-glance .metrics-surface {
  padding-top: var(--ds-space-32);
  padding-bottom: var(--ds-space-48);
}
@media (max-width: 760px) {
  #app .event-workspace .content #rh-overview-glance .metrics-surface {
    padding-top: var(--ds-space-24);
  }
}
/* Summary values stay legible and keep the same colour on hover. */
#app .event-workspace .content #rh-overview-glance .metric-value {
  width: fit-content;
  max-width: 100%;
  color: var(--ds-color-text);
  font-weight: var(--ds-weight-medium);
  font-size: var(--ds-size-metric) !important;
  padding-block: var(--ds-space-8);
}
#app .event-workspace .content #rh-overview-glance .metric-value.metric-value--money {
  width: 100%;
  min-width: 0;
}

@media (hover: hover) and (pointer: fine) {
  #app
    .event-workspace
    .content
    #rh-overview-glance
    .metrics-surface
    > .overview-summary-card:hover {
    transform: translateY(-1px);
  }
}
@media (prefers-reduced-motion: reduce) {
  #app .event-workspace .content #rh-overview-glance .metrics-surface > .overview-summary-card {
    transition: none;
  }
  #app
    .event-workspace
    .content
    #rh-overview-glance
    .metrics-surface
    > .overview-summary-card:hover {
    transform: none;
  }
}
#app
  .event-workspace
  .content
  :is(#sales, #audience, #insights, #rh-overview-glance)
  :is(.rh-card-heading, .section-title)
  :is(h2, h3, h4) {
  min-height: var(--overview-heading-row-height);
  display: flex;
  align-items: center;
  font-size: var(--ds-size-h3) !important;
}
#app .event-workspace .content #sales .overview-section-card-body {
  padding-bottom: var(--ds-space-48);
}
#app .event-workspace .content #ticket-types,
#app .event-workspace .content #audience .panel-pad,
#app .event-workspace .content #insights {
  padding-bottom: var(--ds-space-48);
}
#app .event-workspace .content #insights > .section-title {
  margin-inline: calc(-1 * var(--overview-card-padding)) !important;
  width: calc(100% + 2 * var(--overview-card-padding));
  max-width: none;
}
#app .event-workspace .content #sales .weekly-snapshot > .snapshot-heading,
#app .event-workspace .content #sales .snapshot-card > .snapshot-card-heading {
  --rh-card-heading-after: 0px;
  margin-bottom: 0 !important;
}
#app .event-workspace .content #sales .snapshot-card-body {
  gap: var(--rh-card-content-gap);
}
#app .event-workspace .content #sales .snapshot-empty {
  gap: var(--rh-card-content-gap);
}
#app .event-workspace .content #sales .snapshot-period-label,
#app .event-workspace .content #sales .snapshot-week-status {
  margin-top: var(--rh-card-content-gap);
}
#app .event-workspace .content #sales .snapshot-cards {
  align-items: stretch;
}
#app .event-workspace .content #sales .snapshot-card:not(.snapshot-metric) {
  display: flex;
  flex-direction: column;
}
#app .event-workspace .content #sales .snapshot-card-body {
  flex: 1;
  align-content: start;
}
#app .event-workspace .content #sales .snapshot-card-body--empty {
  align-content: center;
}
</style>
