<script setup>
import { ArrowRightIcon } from '@heroicons/vue/24/outline'
import MoneyAmount from '@/components/MoneyAmount.vue'
import AuthenticatedEmoji from '@/components/AuthenticatedEmoji.vue'
import { pngIconUrl } from '@/constants/pngIcons'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { getDashboardSalesWeek } from '@/services/dashboardService'
import WorkspaceWeeklySnapshot from './WorkspaceWeeklySnapshot.vue'
import WorkspaceEventCountdown from './WorkspaceEventCountdown.vue'
import {
  formatMoneyMinor as money,
  formatNumber as formatNumber,
  formatPercent as formatPercent,
} from '@/utils/dashboardFormat'

import { clampPercent, leadingBuyerSources, overviewEventDate, weeklySales } from './overviewModel'
const number = (value) => (value == null ? 'Not available' : formatNumber(value))
const percent = (value) => (value == null ? 'Not available' : formatPercent(value))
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
// Laravel counts retained admissions, including the original group-ticket entitlement.
const expectedGuests = computed(() => {
  const value = props.overview.sales?.admission_entries_covered
  return Number.isSafeInteger(value) && value >= 0 ? value : null
})
// An order can contain different currencies in historical data; do not sum distinct-order counts.
const registrationOrders = computed(() =>
  metricGroups.value.length === 1 ? metricGroups.value[0].orders : null,
)
const sales = computed(() => props.overview.sales || {})
const revenue = computed(() => props.overview.revenue || {})
const revenueGroup = computed(() =>
  metricGroups.value.find((item) => item.currency === revenue.value.currency),
)
const ticketRevenue = computed(() => {
  const group = revenueGroup.value
  if (!group) return revenue.value.total_minor === 0 ? 0 : null
  return group.ticket_revenue_minor ?? null
})
const revenueExplanation = computed(() => {
  if (ticketRevenue.value !== null) return ''
  const group = revenueGroup.value
  if (group?.unverified_payment_items > 0) return 'Payment verification is incomplete.'
  if (group?.financial_review_items > 0) return 'A payment is under review.'
  if (group?.legacy_refund_amounts_unknown) return 'A historical refund amount is unconfirmed.'
  return ''
})
const traffic = computed(() => props.overview.traffic || {})
const tiers = computed(() => props.overview.ticket_types || [])
const leadingTicket = computed(() => {
  if (!tiers.value.length) return null
  let leader = null
  let ties = 0
  for (const tier of tiers.value) {
    if (tier.sold_units == null || !Number.isSafeInteger(tier.sold_units) || tier.sold_units < 0)
      return null
    if (!leader || tier.sold_units > leader.sold_units) {
      leader = tier
      ties = 1
    } else if (tier.sold_units === leader.sold_units) ties++
  }
  return leader?.sold_units > 0 ? { ...leader, tied: ties > 1 } : null
})
const bestDayThisWeek = computed(() => props.overview.best_sales_day?.this_week)
const isFree = computed(() => event.value.ticket_mode === 'free')
const bookingNoun = (count) =>
  isFree.value ? (count === 1 ? 'place' : 'places') : count === 1 ? 'ticket' : 'tickets'
const unitAction = computed(() => (isFree.value ? 'taken' : 'sold'))
const ticketSummary = computed(() =>
  sales.value.capacity_units == null
    ? 'Ticket capacity is not available.'
    : `Out of ${number(sales.value.capacity_units)} ${bookingNoun(sales.value.capacity_units)}`,
)
const conversionMessage = computed(() => {
  if (traffic.value.unique_visitors == null || traffic.value.converted_visitors == null)
    return 'Visitor conversion is not available.'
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
const sourceLabel = (source) => (source.source_code === 'direct' ? 'Your event link' : source.label)
const phase = computed(
  () =>
    ({ upcoming: 'Upcoming', live: 'Live now', ended: 'Event ended', draft: 'Draft' })[
      event.value.phase
    ] || 'Your event',
)
const eventDate = computed(() => overviewEventDate(event.value))
const amount = (value) =>
  value == null || !revenue.value.currency
    ? 'Not available'
    : money(value, revenue.value.currency, { fractionDigits: 2 })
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
const baseUrl = import.meta.env.BASE_URL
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
  <div class="overview-browse">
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
          <div class="event-hero-copy">
            <span v-if="event.phase !== 'ended'" class="status"
              ><i class="dot"></i>{{ phase }}</span
            >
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
          </div>
          <div class="heading-actions hero-actions">
            <a
              class="overview-hero-link rh-button overview-hero-link--secondary"
              :href="destination('event-page')"
              data-overview-preview
              @click="followOverviewLink($event, 'event-page')"
            >
              View your event page
            </a>
            <a
              class="overview-hero-link rh-button overview-hero-link--edit"
              :href="destination('edit', { tab: 'details' })"
              @click="followOverviewLink($event, 'edit', { tab: 'details' })"
            >
              Edit event
            </a>
          </div>
        </div>
      </div>
      <div class="overview-hero-stats" aria-label="Event summary">
        <article class="overview-hero-stat">
          <span class="overview-hero-stat-label"
            >{{ isFree ? 'Places your guests registered for' : "You've sold"
            }}<svg class="icon" aria-hidden="true"><use href="#ico-ticket" /></svg
          ></span>
          <strong><MoneyAmount :text="number(sales.units_sold)" fit /></strong>
          <small>{{ ticketSummary }}</small>
          <div class="overview-hero-progress" aria-hidden="true">
            <i :style="{ width: progress(sales.sold_percent) }" />
          </div>
        </article>
        <article class="overview-hero-stat">
          <span class="overview-hero-stat-label"
            >{{ isFree ? 'Your ticket charges' : "You've made"
            }}<svg class="icon" aria-hidden="true"><use href="#ico-wallet" /></svg
          ></span>
          <strong><MoneyAmount :text="amount(ticketRevenue)" fit /></strong>
          <small>{{
            isFree ? 'Your event is free' : revenueExplanation || 'From ticket sales'
          }}</small>
        </article>
        <article class="overview-hero-stat">
          <span class="overview-hero-stat-label"
            >{{ isFree ? 'Places still available' : 'You have'
            }}<svg class="icon" aria-hidden="true"><use href="#ico-ticket" /></svg
          ></span>
          <strong><MoneyAmount :text="number(sales.available_units)" fit /></strong>
          <small>{{
            isFree
              ? availabilityNote
              : sales.available_units === 1
                ? 'Ticket left to sell'
                : 'Tickets left to sell'
          }}</small>
        </article>
        <article class="overview-hero-stat">
          <span class="overview-hero-stat-label"
            >Your event page views<img class="icon" :src="pngIconUrl('eye')" alt=""
          /></span>
          <strong><MoneyAmount :text="number(traffic.page_views)" fit /></strong>
          <small>All time</small>
        </article>
      </div>
    </section>
    <section
      id="sales"
      class="rh-overview-section overview-section-group"
      aria-label="Ticket sales charts"
    >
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
          :previous-week-units="sales.previous_week_units"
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
      </div>
    </section>
    <section
      class="overview-ticket-shelf overview-highlights rh-overview-section overview-section-group"
      aria-label="Best-selling ticket"
    >
      <header class="overview-highlight-heading best-ticket-heading">
        <h2 id="best-ticket-heading">
          <AuthenticatedEmoji name="ticket" />
          {{
            isFree
              ? leadingTicket?.tied
                ? 'One of your most popular tickets'
                : 'Your most popular ticket is'
              : leadingTicket?.tied
                ? 'One of your best-selling tickets'
                : 'Your best-selling ticket is'
          }}
        </h2>
      </header>
      <article
        id="ticket-types"
        class="panel overview-best-ticket"
        aria-labelledby="best-ticket-heading"
      >
        <div class="overview-highlight-meta">
          <span class="overview-highlight-period">All time</span>
          <svg class="best-ticket-chip" viewBox="0 0 44 32" fill="none" aria-hidden="true">
            <rect x="1" y="1" width="42" height="30" rx="6" />
            <path d="M15 1v30M29 1v30M1 11h14m14 0h14M1 21h14m14 0h14M15 16h14" />
          </svg>
        </div>
        <template v-if="leadingTicket">
          <h3 class="best-ticket-name">{{ leadingTicket.name }}</h3>
          <dl class="best-ticket-stats">
            <div>
              <dt>{{ isFree ? 'Places taken' : 'Tickets sold' }}</dt>
              <dd>{{ number(leadingTicket.sold_units) }}</dd>
            </div>
            <div>
              <dt>Available</dt>
              <dd>{{ number(leadingTicket.available_units) }}</dd>
            </div>
          </dl>
        </template>
        <p v-else class="best-ticket-empty">
          {{
            !tiers.length
              ? "Your ticket types will appear here once they're set up."
              : tiers.some(
                    (tier) =>
                      tier.sold_units == null ||
                      !Number.isSafeInteger(tier.sold_units) ||
                      tier.sold_units < 0,
                  )
                ? 'Ticket sales totals are not available yet.'
                : isFree
                  ? 'Your most popular ticket will appear after guests register.'
                  : 'Your best-selling ticket will appear after your first sale.'
          }}
        </p>
      </article>
      <header class="overview-highlight-heading best-day-heading">
        <h2 id="best-day-heading"><AuthenticatedEmoji name="calendar" />Your best day this week</h2>
      </header>
      <article class="panel overview-best-day" aria-labelledby="best-day-heading">
        <div class="overview-highlight-meta">
          <span class="overview-highlight-period">This week</span>
        </div>
        <div class="best-day-body">
          <template v-if="bestDayThisWeek?.units_sold > 0 && bestDayThisWeek.label">
            <strong class="best-day-name">{{ bestDayThisWeek.label }}</strong>
            <p>
              {{ number(bestDayThisWeek.units_sold) }}
              {{ bookingNoun(bestDayThisWeek.units_sold) }} {{ unitAction }} that day
            </p>
          </template>
          <template v-else>
            <strong class="best-day-empty">{{
              bestDayThisWeek === undefined
                ? 'Not available yet'
                : isFree
                  ? 'No registrations this week'
                  : 'No ticket sales this week'
            }}</strong>
            <p>
              {{
                isFree
                  ? 'Your best day will appear as guests register this week.'
                  : 'Your best day will appear as guests buy tickets this week.'
              }}
            </p>
          </template>
        </div>
        <small class="best-day-foot">Local time at your event</small>
      </article>
    </section>
    <section
      class="overview-planning rh-overview-section overview-section-group"
      aria-label="Guests and event countdown"
    >
      <article class="overview-plan-card" aria-labelledby="overview-expected-guests-title">
        <header class="overview-plan-heading">
          <h2 id="overview-expected-guests-title">
            <AuthenticatedEmoji name="people" />Total guests expected
          </h2>
        </header>
        <strong class="overview-plan-value" data-expected-guests>{{
          number(expectedGuests)
        }}</strong>
        <p class="overview-plan-note">
          {{
            expectedGuests === null
              ? 'Guest totals are not available yet.'
              : 'Includes guests covered by single and group tickets.'
          }}
        </p>
      </article>
      <WorkspaceEventCountdown :event="event" />
    </section>
    <section
      v-if="event.ticket_mode === 'free'"
      id="rh-free-overview"
      class="rh-overview-section rh-free-overview overview-section-group"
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
          <span>Guests registered</span><strong>{{ expectedGuests ?? 'Not available' }}</strong>
        </article>
        <article class="rh-summary-card">
          <span>Guests who have arrived</span
          ><strong>{{ arrivedGuests ?? 'Not available' }}</strong>
        </article>
      </div>
      <a
        class="rh-button rh-button-outline"
        :href="destination('attendees')"
        @click="followOverviewLink($event, 'attendees')"
        >View registrations</a
      >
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
                  isFree
                    ? 'Where your registrations came from'
                    : 'Where your ticket sales came from'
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
            We count visitors by browser. Page views include repeat visits and reloads; older views
            may be grouped by hour. Someone using another device may be counted again.
          </div>
        </article>
      </div>
    </section>
    <section id="insights" class="section-slim rh-overview-section overview-section-group">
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
            ><MoneyAmount
              :text="
                isFree
                  ? 'Free'
                  : overview.buyers?.unique_buyers === 0
                    ? '—'
                    : amount(overview.buyers?.average_spend_minor)
              "
              fit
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
            overview.peak_buying_time?.label ||
            (isFree ? 'No registrations yet' : 'No purchases yet')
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
    <section
      class="overview-continue rh-overview-section overview-section-group"
      aria-labelledby="overview-continue-title"
    >
      <div class="overview-shelf-heading">
        <div>
          <h2 id="overview-continue-title">
            <AuthenticatedEmoji name="sparkles" />What’s next for your event?
          </h2>
        </div>
      </div>
      <div class="overview-action-rail" role="list" aria-label="Event actions">
        <a
          v-for="item in [
            {
              view: 'share',
              icon: 'share',
              label: 'Spread the word',
              note: 'Reach more guests with sharing links.',
            },
            {
              view: 'attendees',
              icon: 'people',
              label: 'Meet your attendees',
              note: 'See who’s coming to your event.',
            },
            {
              view: 'checkin',
              icon: 'door',
              label: 'Get ready for the door',
              note: 'Welcome your guests with a smooth check-in.',
            },
            {
              view: 'edit',
              tab: 'tickets',
              icon: 'ticket',
              label: 'Make room for more',
              note: 'Manage your ticket types and availability.',
            },
          ]"
          :key="item.view"
          :href="destination(item.view, item.tab ? { tab: item.tab } : {})"
          class="overview-action-card"
          role="listitem"
          @click="followOverviewLink($event, item.view, item.tab ? { tab: item.tab } : {})"
        >
          <div class="overview-action-art" aria-hidden="true">
            <img
              :src="`${baseUrl}images/event-guides/${item.icon}.svg`"
              alt=""
              width="96"
              height="60"
              loading="lazy"
            />
          </div>
          <div class="overview-action-copy">
            <h3>
              {{ item.label }}<ArrowRightIcon class="overview-action-icon" aria-hidden="true" />
            </h3>
            <p>{{ item.note }}</p>
          </div>
        </a>
      </div>
    </section>
  </div>
</template>
