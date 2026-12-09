<script setup>
import MoneyAmount from '@/components/MoneyAmount.vue'
import { pngIconUrl } from '@/constants/pngIcons'
import { computed, nextTick, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useSlug } from '@/composables/useSlug'

import { formatMoneyMinor, formatNumber as number } from '@/utils/dashboardFormat'
import WorkspacePromotionSkeleton from './WorkspacePromotionSkeleton.vue'
import WorkspaceCopyButton from './WorkspaceCopyButton.vue'
import WorkspaceDiscountDetails from './WorkspaceDiscountDetails.vue'
import WorkspaceDiscountIcon from './WorkspaceDiscountIcon.vue'
const props = defineProps({
  loading: Boolean,
  overview: Object,
  codes: Array,
  codeStatus: Function,
  eventId: [String, Number],
})
const emit = defineEmits(['notify', 'navigate'])
const route = useRoute()
const router = useRouter()
const { generateSlug } = useSlug()
const discountLink = (code) => {
  const href = router.resolve({
    name: 'event-details',
    params: { id: props.eventId, slug: generateSlug(props.overview.event?.title || 'event') },
    query: { discount: code.code },
  }).href
  return typeof window === 'undefined' ? href : new URL(href, window.location.origin).href
}
const detailPage = computed(() => route.query.screen === 'discount')
const detail = computed(() => props.codes.find((code) => code.code === route.query.code))
const notify = (message) => emit('notify', message)
const selected = ref(null),
  dialog = ref(null),
  search = ref(''),
  filter = ref('all')
const searchOpen = ref(false)
const searchInput = ref(null)
const searchToggle = ref(null)
async function toggleSearch() {
  searchOpen.value = !searchOpen.value
  await nextTick()
  if (searchOpen.value) searchInput.value?.focus()
  else searchToggle.value?.focus()
}
const labels = {
  available: 'Available',
  paused: 'Paused',
  scheduled: 'Scheduled',
  expired: 'Expired',
  'used-up': 'Used up',
}
const tickets = computed(() =>
  (props.overview.ticket_types || []).map((ticket) => ({
    key: String(ticket.id),
    label: ticket.name,
  })),
)
const discountPerformance = computed(() => props.overview.promotion_performance?.discounts)
const topDiscount = computed(() =>
  discountPerformance.value?.find((code) => Number(code.purchases) > 0),
)
const topDiscountName = computed(() => {
  const top = topDiscount.value
  if (!top) return ''
  const code = props.codes.find((code) => code.code === top.code)
  return code?.partner || code?.name || top.partner || top.name || top.code
})
const eligibleLabels = (values) =>
  values?.includes('all')
    ? 'All ticket types'
    : (values || [])
        .map(
          (key) =>
            tickets.value.find(
              (ticket) =>
                ticket.key === String(key) ||
                ticket.label.toLowerCase() === String(key).toLowerCase(),
            )?.label ||
            { early: 'Early bird', general: 'General admission', vip: 'VIP' }[key] ||
            key,
        )
        .join(', ')
const amount = (code) =>
  code.type === 'fixed'
    ? `${formatMoneyMinor(Number(code.value) * 100, props.overview.revenue?.currency || 'NGN', { fractionDigits: 2 })} off`
    : `${Number(code.value)}% off`
const prettyDate = (value) =>
  new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${value}T12:00:00Z`))
const dateLabel = (code) =>
  code.start && code.end
    ? `${prettyDate(code.start)} – ${prettyDate(code.end)}`
    : code.start
      ? `From ${prettyDate(code.start)}`
      : code.end
        ? `Until ${prettyDate(code.end)}`
        : ''
const filtered = computed(() =>
  props.codes.filter(
    (code) =>
      [code.code, code.name, code.partner, eligibleLabels(code.eligible)]
        .join(' ')
        .toLowerCase()
        .includes(search.value.trim().toLowerCase()) &&
      (filter.value === 'all' || props.codeStatus(code) === filter.value),
  ),
)
function openEditor(code = null) {
  emit('navigate', {
    view: 'promo',
    screen: code ? 'edit-discount' : 'create-discount',
    ...(code ? { code: code.code } : {}),
    ...(code && route.query.discountPage ? { discountPage: route.query.discountPage } : {}),
  })
}
function codeAction() {
  {
    notify('Discount changes aren’t connected yet. Your code hasn’t changed.')
    return
  }
}
function showDetails(code) {
  emit('navigate', {
    view: 'promo',
    screen: 'discount',
    code: code.code,
    ...(route.query.discountPage ? { discountPage: route.query.discountPage } : {}),
  })
}
function editSelected() {
  dialog.value.close()
  openEditor(selected.value)
}
function backdrop(event) {
  if (event.target === dialog.value) {
    const box = dialog.value.getBoundingClientRect()
    if (
      event.clientX < box.left ||
      event.clientX > box.right ||
      event.clientY < box.top ||
      event.clientY > box.bottom
    )
      dialog.value.close()
  }
}
</script>

<template>
  <WorkspaceDiscountDetails
    v-if="detailPage"
    :item="detail"
    :event-id="eventId"
    :code-status="codeStatus"
    :eligible-labels="eligibleLabels"
    :amount="amount"
    @action="openEditor"
    @navigate="$emit('navigate', $event)"
    @notify="notify"
  />
  <section
    v-else
    aria-labelledby="rh-discounts-title"
    class="rh-screen rh-d13"
    data-route="discounts"
    @click.stop
    @submit.stop
    @keydown.stop
  >
    <div class="rh-page-heading rh-d13-page-heading">
      <span
        class="rh-discount-hero-art rh-hero-art-bounce"
        :style="{ backgroundImage: `url(${pngIconUrl('discount')})` }"
        aria-hidden="true"
      />
      <div class="rh-discount-hero-copy">
        <span class="rh-eyebrow">GROW SALES / DISCOUNT CODES</span>
        <h1 id="rh-discounts-title" class="rh-d13-icon-heading">
          <WorkspaceDiscountIcon name="discount" :size="28" />
          <span>Give your buyers a discount</span>
        </h1>
        <p>Let your guests pay less for their tickets.</p>
      </div>
      <button
        class="rh-button rh-button-dark"
        id="rh-d13-create"
        @click="openEditor()"
        type="button"
      >
        Create discount code
      </button>
    </div>
    <WorkspacePromotionSkeleton v-if="loading" variant="discounts" body-only />
    <div v-show="!loading" style="display: contents">
      <div
        aria-label="Discount code summary"
        class="rh-summary-grid rh-d13-metrics rh-promotion-summary"
      >
        <article class="rh-summary-card">
          <span class="rh-d13-metric-label"
            ><img
              :src="pngIconUrl('discount')"
              width="20"
              height="20"
              alt=""
              aria-hidden="true"
            />Discount codes you've created</span
          ><strong id="rh-code-total">{{
            overview.promotion_performance?.codes_created == null
              ? 'Not available'
              : number(overview.promotion_performance.codes_created)
          }}</strong>
        </article>
        <article class="rh-summary-card">
          <span class="rh-d13-metric-label">
            <img :src="pngIconUrl('ticket')" width="20" height="20" alt="" aria-hidden="true" />
            Your most purchased code
          </span>
          <small v-if="topDiscount" class="rh-code-leading-context">
            {{ number(topDiscount.purchases) }}
            {{ topDiscount.purchases === 1 ? 'purchase' : 'purchases' }} on
          </small>
          <strong id="rh-code-leading" :class="{ 'has-purchase-context': topDiscount }">{{
            topDiscountName || (discountPerformance ? 'No purchases yet' : 'Not available')
          }}</strong>
          <small
            v-if="topDiscount && topDiscountName !== topDiscount.code"
            class="rh-code-leading-code"
            >{{ topDiscount.code }}</small
          >
        </article>
        <article class="rh-summary-card">
          <span class="rh-d13-metric-label"
            ><img
              :src="pngIconUrl('chart')"
              width="20"
              height="20"
              alt=""
              aria-hidden="true"
            />Times your codes were used</span
          ><strong id="rh-code-uses">{{
            overview.promotion_performance?.times_used == null
              ? 'Not available'
              : number(overview.promotion_performance.times_used)
          }}</strong>
        </article>
      </div>
      <section class="rh-module rh-d13-list" aria-labelledby="rh-discount-list-title">
        <header class="rh-module-title rh-d13-list-head rh-card-heading">
          <div>
            <h2 id="rh-discount-list-title">
              <WorkspaceDiscountIcon name="discount" />Your discount codes
            </h2>
          </div>
          <div class="rh-d13-tools" role="group" aria-label="Discount code tools">
            <button
              ref="searchToggle"
              class="rh-d13-search-toggle"
              type="button"
              aria-label="Search discount codes"
              aria-controls="rh-d13-search"
              :aria-expanded="searchOpen"
              :class="{ 'is-active': searchOpen || search }"
              @click="toggleSearch"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.7"
                stroke-linecap="round"
                aria-hidden="true"
              >
                <circle cx="10.5" cy="10.5" r="6.5" />
                <path d="m16 16 4.5 4.5" />
              </svg>
            </button>
            <label class="rh-d13-search" :class="{ 'is-open': searchOpen }"
              ><span class="rh-d13-sr">Search codes</span
              ><svg
                aria-hidden="true"
                fill="none"
                height="18"
                stroke="currentColor"
                stroke-width="1.7"
                viewBox="0 0 24 24"
                width="18"
              >
                <image
                  :href="pngIconUrl('search')"
                  width="24"
                  height="24"
                  preserveAspectRatio="xMidYMid meet"
                /></svg
              ><input
                autocomplete="off"
                id="rh-d13-search"
                ref="searchInput"
                @keydown.esc.prevent="searchOpen && toggleSearch()"
                v-model="search"
                placeholder="Search codes"
                type="search"
            /></label>
            <label
              class="rh-d13-filter"
              :class="{ 'is-active': filter !== 'all' }"
              :title="filter === 'all' ? 'Filter discount codes' : `Filter: ${labels[filter]}`"
              ><span class="rh-d13-sr">Filter discount codes</span>
              <svg
                class="rh-d13-filter-icon"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.6"
                stroke-linecap="round"
                aria-hidden="true"
              >
                <path d="M4 7h16M4 17h16" />
                <circle cx="9" cy="7" r="2" fill="var(--ds-color-surface)" />
                <circle cx="15" cy="17" r="2" fill="var(--ds-color-surface)" /></svg
              ><select id="rh-d13-filter" v-model="filter">
                <option value="all">All codes</option>
                <option value="available">Available</option>
                <option value="scheduled">Scheduled</option>
                <option value="paused">Paused</option>
                <option value="expired">Expired</option>
                <option value="used-up">Used up</option>
              </select></label
            >
          </div>
        </header>
        <div
          class="rh-table-scroll rh-d13-table-scroll"
          role="region"
          aria-labelledby="rh-discount-list-title"
          tabindex="0"
        >
          <table
            role="table"
            class="rh-data-table rh-d13-table"
            aria-labelledby="rh-discount-list-title"
          >
            <caption class="rh-d13-sr">
              Discount codes, offers, usage and status on this page
            </caption>
            <thead>
              <tr>
                <th scope="col">Code</th>
                <th scope="col">Offer</th>
                <th scope="col">Eligible tickets</th>
                <th scope="col">Uses / limit</th>
                <th scope="col">Status</th>
                <th scope="col" class="rh-th-action">Actions</th>
              </tr>
            </thead>
            <tbody id="rh-code-rows">
              <tr v-for="code in filtered" :key="code.code" role="row">
                <td role="cell" data-label="Code">
                  <strong class="rh-d13-code">{{ code.partner || code.name || code.code }}</strong
                  ><span class="rh-d13-code-sub"
                    >Code - <em>{{ code.code }}</em></span
                  >
                </td>
                <td role="cell" data-label="Offer">
                  <span class="rh-d13-offer"><MoneyAmount :text="amount(code)" /></span>
                </td>
                <td role="cell" data-label="Tickets">
                  <span class="rh-d13-eligible">{{ eligibleLabels(code.eligible) }}</span
                  ><span v-if="dateLabel(code)" class="rh-d13-note rh-d13-condition">{{
                    dateLabel(code)
                  }}</span>
                </td>
                <td role="cell" data-label="Uses">
                  <span class="rh-d13-uses">{{ code.used }} of {{ code.limit }}</span>
                  <div class="rh-d13-mini-bar">
                    <span :style="{ width: `${Math.min(100, (code.used / code.limit) * 100)}%` }" />
                  </div>
                </td>
                <td role="cell" data-label="Status">
                  <span class="rh-d13-status" :class="codeStatus(code)">{{
                    labels[codeStatus(code)]
                  }}</span>
                </td>
                <td role="cell" data-label="Actions">
                  <div class="rh-d13-actions">
                    <button data-d13-action="details" type="button" @click="showDetails(code)">
                      View details</button
                    ><button
                      class="rh-d13-more"
                      type="button"
                      :aria-label="`${{ available: 'Pause', paused: 'Resume', scheduled: 'Start now', expired: 'Reactivate', 'used-up': 'Increase limit for' }[codeStatus(code)]} ${code.code}`"
                      @click="codeAction(code)"
                    >
                      <template>{{
                        {
                          available: 'Pause code',
                          paused: 'Resume code',
                          scheduled: 'Start now',
                          expired: 'Reactivate',
                          'used-up': 'Increase limit',
                        }[codeStatus(code)]
                      }}</template></button
                    ><WorkspaceCopyButton
                      button-class="rh36-icon-copy"
                      line-icon
                      compact
                      :value="discountLink(code)"
                      :label="`Copy link for ${code.code}`"
                      @notify="$emit('notify', $event)"
                    />
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="rh-d13-empty" id="rh-d13-empty" v-if="!filtered.length">
          <strong>{{
            codes.length ? 'No matching discount codes' : "You haven't created a discount code yet."
          }}</strong>
          <p v-if="codes.length">Try a different search or filter.</p>
        </div>
        <div class="rh-module-foot rh-d13-list-foot">
          <span id="rh-code-count-footer"
            >Showing {{ filtered.length }} of {{ codes.length }}
            {{ codes.length === 1 ? 'code' : 'codes' }}</span
          >
        </div>
      </section>
      <div class="rh-d13-footer-note">
        <svg
          aria-hidden="true"
          fill="none"
          height="18"
          stroke="currentColor"
          stroke-width="1.8"
          viewBox="0 0 24 24"
          width="18"
        >
          <image
            :href="pngIconUrl('info')"
            width="24"
            height="24"
            preserveAspectRatio="xMidYMid meet"
          />
        </svg>
        <p>
          <strong>Before sharing a code:</strong> Checkout isn’t connected yet, so these codes can’t
          be used to buy tickets or record sales.
        </p>
        <button
          class="rh-d13-inline-link"
          id="rh-d13-checkout-info"
          @click="
            notify(
              'Checkout isn’t connected yet, so these codes can’t be used to buy tickets or record sales.',
            )
          "
          type="button"
        >
          How codes will work
        </button>
      </div>
      <dialog
        aria-labelledby="rh-d13-dialog-title"
        class="rh-d13-dialog"
        id="rh-d13-dialog"
        ref="dialog"
        @click="backdrop"
      >
        <div class="rh-d13-dialog-inner">
          <div class="rh-d13-dialog-top">
            <div>
              <span class="rh-eyebrow">DISCOUNT DETAILS</span>
              <h2 id="rh-d13-dialog-title">
                <WorkspaceDiscountIcon name="discount" />{{ selected?.code || 'Discount code' }}
              </h2>
            </div>
            <button
              aria-label="Close details"
              class="rh-icon-button"
              id="rh-d13-dialog-close"
              @click="dialog.close()"
              type="button"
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
          <div v-if="selected" id="rh-d13-dialog-body">
            <div
              v-for="(value, label) in {
                Offer: amount(selected),
                'Eligible tickets': eligibleLabels(selected.eligible),
                Status: labels[codeStatus(selected)],
                Uses: `${selected.used} of ${selected.limit}`,
                'Remaining uses': Math.max(0, selected.limit - selected.used),
                'Start date': selected.start ? prettyDate(selected.start) : 'Immediately',
                'End date': selected.end ? prettyDate(selected.end) : 'No extra restriction',
                'Sales from this code': 'Not connected to checkout',
              }"
              :key="label"
              class="rh-d13-detail-row"
            >
              <span>{{ label }}</span
              ><strong>{{ value }}</strong>
            </div>
            <p class="rh-d13-dialog-hint">
              Discount usage will appear here when checkout supports discount codes.
            </p>
            <p v-if="selected.used > 0" class="rh-d13-dialog-hint">
              <strong>Existing uses:</strong> You can’t change the code or discount after use. You
              can change future dates, eligible tickets, and the use limit.
            </p>
          </div>
          <div class="rh-d13-dialog-actions">
            <button
              class="rh-button rh-button-dark"
              id="rh-d13-dialog-edit"
              @click="editSelected"
              type="button"
            >
              Edit offer</button
            ><WorkspaceCopyButton
              button-class="rh-button rh-button-outline"
              compact
              text="Copy code"
              :value="selected?.code || ''"
              label="Copy discount code"
              @notify="notify"
            /><button
              class="rh-button rh-button-outline"
              id="rh-d13-dialog-done"
              @click="dialog.close()"
              type="button"
            >
              Close
            </button>
          </div>
        </div>
      </dialog>
    </div>
  </section>
</template>
<style>
.event-workspace .rh-discount-creator-phrase {
  display: inline-block;
}
.event-workspace .rh-discount-word-swap {
  display: inline-grid;
  vertical-align: bottom;
}
.event-workspace .rh-discount-word-swap > span {
  grid-area: 1 / 1;
  animation: rh-discount-word-swap 8s ease-in-out infinite;
}
.event-workspace .rh-discount-word-swap > span + span {
  animation-delay: -4s;
}
@keyframes rh-discount-word-swap {
  0%,
  44%,
  100% {
    opacity: 1;
    transform: translateY(0);
  }
  49% {
    opacity: 0;
    transform: translateY(-0.15em);
  }
  50%,
  94% {
    opacity: 0;
    transform: translateY(0.15em);
  }
  99% {
    opacity: 1;
    transform: translateY(0);
  }
}
@media (prefers-reduced-motion: reduce) {
  .event-workspace .rh-discount-word-swap > span {
    animation: none;
  }
  .event-workspace .rh-discount-word-swap > span:first-child {
    display: none;
  }
  .event-workspace .rh-discount-word-swap > span + span::before {
    content: 'with ';
  }
}

#app .event-workspace [data-route='discounts'] .rh-d13-list {
  --discount-table-gutter: var(--ds-space-32);
  padding: 0;
  border: 1px solid var(--ds-color-border);
  border-radius: var(--ds-radius-card);
  background: var(--ds-color-surface);
  overflow: hidden;
}
#app .event-workspace [data-route='discounts'] .rh-d13-list-head {
  display: block;
  padding: var(--ds-space-24) var(--discount-table-gutter);
  margin: 0 !important;
  border-bottom: 1px solid var(--ds-color-border);
  background: color-mix(in srgb, var(--ds-color-surface-subtle) 55%, var(--ds-color-surface));
}
#app .event-workspace [data-route='discounts'] .rh-d13-list-head h2 {
  display: flex;
  align-items: center;
  gap: var(--ds-space-8);
  color: var(--ds-color-text);
  font-weight: var(--ds-weight-semibold);
}
#app .event-workspace [data-route='discounts'] .rh-d13-list-head p {
  margin: 0;
  color: var(--ds-color-text-secondary);
}
#app .event-workspace [data-route='discounts'] .rh-d13-tools {
  display: grid;
  grid-template-columns: minmax(100px, 160px) 150px;
  justify-content: end;
  align-items: center;
  gap: var(--ds-space-16);
  margin: 0;
  padding: var(--ds-space-24) var(--discount-table-gutter);
  border-bottom: 1px solid var(--ds-color-border);
  background: var(--ds-color-surface);
}
#app .event-workspace [data-route='discounts'] :is(.rh-d13-search, .rh-d13-filter) {
  width: 100%;
  min-width: 0;
  max-width: none;
  height: 38px;
  margin: 0;
  box-sizing: border-box;
  border-color: var(--ds-color-border-control);
  border-radius: var(--ds-radius-control);
  background: var(--ds-color-surface);
}
#app .event-workspace [data-route='discounts'] :is(.rh-d13-search input, .rh-d13-filter select) {
  min-height: 36px;
  margin: 0;
  color: var(--ds-color-text);
  font: inherit;
  font-size: var(--ds-size-body);
  box-shadow: none;
}
#app .event-workspace [data-route='discounts'] .rh-d13-table {
  width: 100%;
  min-width: 800px;
  table-layout: fixed;
  border-collapse: collapse;
}
#app .event-workspace [data-route='discounts'] .rh-d13-table :is(th, td) {
  padding: var(--ds-space-20) var(--ds-space-16);
  border-color: var(--ds-color-border);
  overflow-wrap: anywhere;
}
#app .event-workspace [data-route='discounts'] .rh-d13-table :is(th, td):first-child {
  width: 25%;
  padding-left: var(--discount-table-gutter);
}
#app .event-workspace [data-route='discounts'] .rh-d13-table :is(th, td):nth-child(2) {
  width: 10%;
}
#app .event-workspace [data-route='discounts'] .rh-d13-table :is(th, td):nth-child(3) {
  width: 18%;
}
#app .event-workspace [data-route='discounts'] .rh-d13-table :is(th, td):nth-child(4) {
  width: 15%;
}
#app .event-workspace [data-route='discounts'] .rh-d13-table :is(th, td):nth-child(5) {
  width: 12%;
}
#app .event-workspace [data-route='discounts'] .rh-d13-table :is(th, td):last-child {
  width: 20%;
  padding-right: var(--discount-table-gutter);
}
#app .event-workspace [data-route='discounts'] .rh-d13-table thead th {
  padding-block: var(--ds-space-16);
  border-top: 0;
  border-radius: 0;
  background: var(--ds-color-surface);
  color: var(--ds-color-text-secondary);
  font-size: var(--ds-size-small);
  font-weight: var(--ds-weight-medium);
  text-transform: none;
  letter-spacing: normal;
  white-space: normal;
}
#app .event-workspace [data-route='discounts'] .rh-d13-list-foot {
  padding: var(--ds-space-16) var(--discount-table-gutter);
  border-top: 1px solid var(--ds-color-border);
  background: var(--ds-color-surface);
}
#app .event-workspace [data-route='discounts'] .rh-d13-table-scroll:focus-visible {
  outline: 2px solid var(--ds-color-brand);
  outline-offset: -2px;
}
#app .event-workspace [data-route='discounts'] .rh-d13-mobile-hint {
  display: none;
}
@media (max-width: 760px) {
  #app .event-workspace [data-route='discounts'] .rh-d13-list {
    --discount-table-gutter: var(--ds-space-24);
  }
}
.event-workspace .rh-d13-icon-heading {
  display: flex;
  align-items: baseline;
}
.event-workspace .rh-d13-metrics .rh-d13-metric-label {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.event-workspace .rh-d13-metric-label img {
  flex-shrink: 0;
  object-fit: contain;
}
.event-workspace .rh-d13-dialog {
  margin: auto;
}
.event-workspace .rh-d13-dialog:not([open]) {
  display: none;
}
</style>
