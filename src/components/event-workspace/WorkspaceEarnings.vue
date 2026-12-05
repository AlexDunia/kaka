<script setup>
import MoneyAmount from '@/components/MoneyAmount.vue'
import WorkspaceTabEmoji from './WorkspaceTabEmoji.vue'
import AuthenticatedEmoji from '@/components/AuthenticatedEmoji.vue'
import AuthenticatedPageSkeleton from '@/components/AuthenticatedPageSkeleton.vue'
import { usePageLoading } from '@/composables/usePageLoading'

import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useWorkspacePrivacy } from '@/composables/useWorkspacePrivacy'
import {
  formatMoneyMinor,
  formatNumber as number,
  formatPercent as percent,
} from '@/utils/dashboardFormat'

import { getEventShareLinks } from '@/services/dashboardShareService'
import WorkspaceFinancialRecords from './WorkspaceFinancialRecords.vue'
import { buildEarnings, tierKey } from './earningsModel'
import WorkspaceEarningsDetails from './WorkspaceEarningsDetails.vue'
import WorkspaceEarningsPayouts from './WorkspaceEarningsPayouts.vue'
const props = defineProps({ overview: { type: Object, required: true }, eventId: [String, Number] })
const route = useRoute()
const emit = defineEmits(['navigate', 'refresh'])
const tab = ref('sales')
const eventKey = computed(() => props.eventId || props.overview.event?.id || 'earnings')
const free = computed(() => false)
const codes = ref([]),
  links = ref([]),
  linksError = ref('')
const linksLoading = ref(false)
let linksRequest = 0
async function loadLinks() {
  const request = ++linksRequest
  linksError.value = ''
  linksLoading.value = true
  try {
    const result = await getEventShareLinks(eventKey.value)
    if (request === linksRequest) links.value = result
  } catch {
    if (request === linksRequest)
      linksError.value = 'We couldn’t load your sharing links. Try again.'
  } finally {
    if (request === linksRequest) linksLoading.value = false
  }
}
onMounted(loadLinks)
onBeforeUnmount(() => {
  linksRequest++
})
watch(eventKey, () => {
  links.value = []
  loadLinks()
})
const model = computed(() =>
  buildEarnings({
    overview: props.overview,
    codes: codes.value,
    links: links.value,
  }),
)
const screen = computed(() =>
  ['ticket', 'code', 'source', 'person', 'buyers'].includes(route.query.screen)
    ? route.query.screen
    : '',
)
function navigate(values = {}) {
  emit('navigate', { view: 'payout', ...values })
}
const destination = (values) =>
  `${route.path}?${new URLSearchParams({ view: 'payout', ...values })}`
function openTier(tier) {
  navigate({ screen: 'ticket', tier: tierKey(tier) })
}
const { amountsHidden: hidden, toggleAmounts } = useWorkspacePrivacy()
const money = (value) =>
  value == null
    ? '—'
    : hidden.value
      ? '••••••'
      : formatMoneyMinor(value, props.overview.revenue?.currency || 'NGN', { fractionDigits: 2 })
const sales = computed(() => props.overview.sales || {})
const revenue = computed(() => props.overview.revenue || {})
const tiers = computed(() => props.overview.ticket_types || [])
const progress = (value) => `${Math.min(100, Math.max(0, Number(value) || 0))}%`
const share = (tier) =>
  revenue.value.total_minor ? (100 * tier.revenue_minor) / revenue.value.total_minor : 0
const tabs = [
  { key: 'sales', label: 'Earnings', emoji: 'wallet' },
  { key: 'discounts', label: 'Discount codes', emoji: 'discount' },
  { key: 'social', label: 'Social links', emoji: 'link' },
  { key: 'payouts', label: 'Payouts', emoji: 'wallet' },
]
watch(
  () => route.query.tab,
  (value) => {
    tab.value = tabs.some((item) => item.key === value) ? value : 'sales'
  },
  { immediate: true },
)
function selectTab(key) {
  if (key === tab.value) return
  tab.value = key
  navigate({ tab: key })
}
function moveTab(e, index) {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
  e.preventDefault()
  const next =
    e.key === 'Home'
      ? 0
      : e.key === 'End'
        ? tabs.length - 1
        : (index + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length
  selectTab(tabs[next].key)
  e.currentTarget.parentElement.children[next].focus()
}
const pageSkeleton = usePageLoading({
  pending: () => linksLoading.value && (tab.value === 'social' || screen.value === 'source'),
  key: () =>
    [
      eventKey.value,
      tab.value,
      screen.value,
      route.query.tier,
      route.query.code,
      route.query.source,
      route.query.person,
    ].join(':'),
})
</script>
<template>
  <section
    :data-page-loading="pageSkeleton || undefined"
    :aria-busy="pageSkeleton"
    data-route="earnings"
    class="rh-screen"
  >
    <section v-if="free" class="rhe-card workspace-empty">
      <h1><AuthenticatedEmoji name="wallet" />This event is free</h1>
      <p>Free registrations don’t have ticket earnings or payouts.</p>
      <button class="rh-button rh-button-outline" @click="emit('navigate', 'attendees')">
        View attendees
      </button>
    </section>
    <template v-else>
      <header v-if="!screen" class="rh-promotion-header rh-workspace-tab-header">
        <div
          class="rhe-tabs rh-tabbar rh-hero-tabs rh-workspace-tabs"
          role="tablist"
          aria-label="Earnings sections"
        >
          <button
            v-for="(item, index) in tabs"
            :id="`earnings-tab-${item.key}`"
            :key="item.key"
            class="rh-tab"
            role="tab"
            :aria-controls="item.key === 'payouts' ? 'rhe-payouts' : `earnings-panel-${item.key}`"
            :aria-selected="tab === item.key"
            :tabindex="tab === item.key ? 0 : -1"
            @click="selectTab(item.key)"
            @keydown="moveTab($event, index)"
          >
            <WorkspaceTabEmoji :name="item.emoji" />
            {{ item.label }}
          </button>
        </div>
      </header>
      <div v-if="!screen" class="rhe-head rhe-privacy-controls">
        <button class="rh-button rh-button-outline" :aria-pressed="hidden" @click="toggleAmounts">
          {{ hidden ? 'Show amounts' : 'Hide amounts' }}
        </button>
      </div>
      <AuthenticatedPageSkeleton
        v-if="pageSkeleton"
        :variant="screen ? 'earnings-detail' : tab === 'payouts' ? 'payouts' : 'earnings'"
      />
      <div
        v-if="!screen && tab === 'sales'"
        id="earnings-panel-sales"
        role="tabpanel"
        aria-labelledby="earnings-tab-sales"
      >
        <WorkspaceFinancialRecords :event-id="eventKey" @changed="emit('refresh')" />

        <section class="rhe-earn-section">
          <div class="rhe-section-head rh-card-heading rh-card-heading--plain">
            <div>
              <h2><AuthenticatedEmoji name="wallet" />Earnings by ticket type</h2>
              <p>See prices, tickets sold, and earnings for each ticket type.</p>
            </div>
          </div>
          <div class="rhe-card rhe-money-list">
            <div v-for="tier in tiers" :key="tier.id" class="rhe-money-row">
              <div class="rhe-row-label">
                <strong>{{ tier.name }}</strong
                ><small
                  ><MoneyAmount
                    :text="
                      tier.price_minor == null
                        ? ''
                        : money(tier.price_minor) + ' current price per ticket · '
                    "
                  />{{ number(tier.sold_units) }} sold</small
                ><button class="rhea-inline-link" @click="openTier(tier)">View details</button>
              </div>
              <div class="rhe-track money-graphic" aria-hidden="true">
                <span :style="{ width: progress(share(tier)) }" />
              </div>
              <div class="rhe-row-value">
                <strong><MoneyAmount :text="money(tier.revenue_minor)" fit /></strong
                ><small class="money-graphic">{{ percent(share(tier)) }} of money made</small>
              </div>
            </div>
            <p v-if="!tiers.length" class="workspace-empty">
              Your ticket earnings will appear here after your first sale.
            </p>
          </div>
        </section>
        <section class="rhe-earn-section">
          <div class="rhe-section-head rh-card-heading rh-card-heading--plain">
            <div>
              <h2><AuthenticatedEmoji name="ticket" />How your tickets are selling</h2>
              <p>See tickets sold and remaining for each ticket type.</p>
            </div>
          </div>
          <div class="rhe-card rhe-count-list">
            <div class="rhe-total-count">
              <div>
                <strong
                  >{{ number(sales.units_sold) }}
                  <span>of {{ number(sales.capacity_units) }} tickets sold</span></strong
                ><small>{{ number(sales.available_units) }} tickets left to sell</small>
              </div>
              <strong class="rhe-total-percent">{{ percent(sales.sold_percent) }} sold</strong>
            </div>
            <div
              class="rhe-track rhe-total-track"
              role="progressbar"
              aria-label="Ticket units sold"
              :aria-valuenow="sales.units_sold || 0"
              aria-valuemin="0"
              :aria-valuemax="sales.capacity_units || 0"
            >
              <span :style="{ width: progress(sales.sold_percent) }" />
            </div>
            <div class="rhe-detail-list">
              <div v-for="tier in tiers" :key="tier.id" class="rhe-sale-detail">
                <div class="rhea-ticket-row">
                  <div class="rhe-row-label">
                    <strong>{{ tier.name }}</strong
                    ><small
                      ><MoneyAmount
                        :text="
                          tier.price_minor == null ? '' : money(tier.price_minor) + ' per ticket'
                        "
                    /></small>
                  </div>
                  <div class="rhe-count-progress">
                    <div class="rhe-count-label">
                      <strong
                        >{{ number(tier.sold_units) }} of
                        {{ number(tier.effective_capacity_units) }} sold</strong
                      ><small>{{ number(tier.available_units) }} left</small>
                    </div>
                    <div
                      class="rhe-track"
                      role="progressbar"
                      :aria-label="`${tier.name} sold`"
                      :aria-valuenow="tier.sold_units"
                      aria-valuemin="0"
                      :aria-valuemax="tier.effective_capacity_units"
                    >
                      <span :style="{ width: progress(tier.sold_percent) }" />
                    </div>
                  </div>
                  <button class="rh-button rh-button-outline rhea-view" @click="openTier(tier)">
                    View details
                  </button>
                </div>
              </div>
            </div>
            <div class="rhe-all-records">
              <button class="rh-button rh-button-outline" @click="navigate({ screen: 'buyers' })">
                See who bought your tickets
              </button>
            </div>
          </div>
        </section>
        <section class="rhe-earn-section">
          <div class="rhe-section-head rh-card-heading rh-card-heading--plain">
            <div>
              <h2><AuthenticatedEmoji name="chart" />See where your sales came from</h2>
              <p>See sales from discount codes and social links.</p>
            </div>
          </div>
          <div class="rhea-overview">
            <article class="rhe-card">
              <div class="rh-card-heading rh-card-heading--stacked rh-card-heading--inset">
                <h3><AuthenticatedEmoji name="discount" />Discount codes</h3>
              </div>
              <strong class="rhea-metric"
                ><MoneyAmount :text="money(model.discount.paid)" fit
              /></strong>
              <p>
                {{
                  model.discount.count == null
                    ? 'View sales from your offers'
                    : `${number(model.discount.count)} tickets sold using discount codes`
                }}
              </p>
              <a
                class="rh-button rh-button-outline"
                :href="destination({ tab: 'discounts' })"
                @click.prevent="selectTab('discounts')"
                >See sales by code</a
              >
            </article>
            <article class="rhe-card">
              <div class="rh-card-heading rh-card-heading--stacked rh-card-heading--inset">
                <h3><AuthenticatedEmoji name="link" />Social links</h3>
              </div>
              <strong class="rhea-metric"
                ><MoneyAmount :text="money(model.social.paid)" fit
              /></strong>
              <p>
                {{
                  model.social.count == null
                    ? 'View sales from your sharing links'
                    : `${number(model.social.count)} tickets sold through sharing links`
                }}
              </p>
              <a
                class="rh-button rh-button-outline"
                :href="destination({ tab: 'social' })"
                @click.prevent="selectTab('social')"
                >See social link sales</a
              >
            </article>
          </div>
          <p class="rhea-note">
            A sale can use both a discount code and a social link. Don’t add these amounts together.
          </p>
        </section>
        <section class="rhe-card rhe-get-paid">
          <div class="rh-card-heading rh-card-heading--plain rh-card-heading--stacked">
            <h2><AuthenticatedEmoji name="wallet" />Getting your money</h2>
            <p>Add a bank account to receive your ticket earnings.</p>
          </div>
          <button class="rh-button rh-button-dark" @click="selectTab('payouts')">
            Set up payouts
          </button>
        </section>
      </div>
      <WorkspaceEarningsPayouts
        v-if="!screen && tab === 'payouts'"
        :overview="overview"
        :money="money"
      />
      <WorkspaceEarningsDetails
        v-if="screen || ['discounts', 'social'].includes(tab)"
        :model="model"
        :overview="overview"
        :money="money"
        :tab="tab"
        @refresh="emit('refresh')"
        @navigate="emit('navigate', $event)"
      />
      <p v-if="linksError" role="status" class="rhea-sample-note">
        {{ linksError }} <button class="rhea-inline-link" @click="loadLinks">Try again</button>
      </p>
    </template>
  </section>
</template>

<style scoped>
[data-route='earnings'][data-page-loading]
  > :not(.rhe-head, .rh-workspace-tab-header, .auth-skeleton) {
  display: none !important;
}
</style>
