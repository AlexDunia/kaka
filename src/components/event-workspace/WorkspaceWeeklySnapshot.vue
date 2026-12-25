<script setup>
import { computed } from 'vue'
import { ArrowRightIcon, PlusIcon } from '@heroicons/vue/24/outline'
import MoneyAmount from '@/components/MoneyAmount.vue'
import AuthenticatedEmoji from '@/components/AuthenticatedEmoji.vue'
import SkeletonBlock from '@/components/SkeletonBlock.vue'
import SkeletonTableRows from '@/components/SkeletonTableRows.vue'
import { formatNumber as number } from '@/utils/dashboardFormat'

const props = defineProps({
  points: { type: Array, required: true },
  selectedWeek: { type: String, default: 'all' },
  currentWeek: String,
  previousWeekUnits: Number,
  details: Object,
  loading: Boolean,
  error: String,
  isFree: Boolean,
  hasSharingLinks: Boolean,
  discountsHref: String,
  createDiscountHref: String,
  sharingLinksHref: String,
  purchasesHref: String,
  moneyLabel: String,
})
const emit = defineEmits([
  'select',
  'view-purchases',
  'create-discount',
  'create-link',
  'view-discounts',
  'view-links',
])
function followLink(event, action) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  emit(action)
}
const selectedIndex = computed(() =>
  props.points.findIndex((point) => point.date === props.selectedWeek),
)
const title = computed(() => {
  const subject = props.isFree ? 'Your registrations' : 'Your ticket sales'
  if (props.selectedWeek === 'all') return `${subject} so far`
  return props.selectedWeek === props.currentWeek
    ? `${subject} this week`
    : `${subject} in week ${selectedIndex.value + 1}`
})
const total = computed(() => props.details?.units_sold ?? null)
const comparison = computed(() => {
  if (props.selectedWeek === 'all' || total.value == null) return ''
  const previous =
    props.selectedWeek === props.currentWeek
      ? props.previousWeekUnits
      : selectedIndex.value > 0
        ? props.points[selectedIndex.value - 1]?.units_sold
        : null
  if (previous == null) return 'Comparison is not available for this week.'
  return total.value > previous
    ? props.selectedWeek === props.currentWeek
      ? 'More than this time last week'
      : 'More than last week'
    : total.value < previous
      ? props.selectedWeek === props.currentWeek
        ? 'Fewer than this time last week'
        : 'Fewer than last week'
      : props.selectedWeek === props.currentWeek
        ? 'Same as this time last week'
        : 'Same as last week'
})
const sources = computed(() =>
  (props.details?.sources || [])
    .filter((source) => Number(source.units_sold) > 0)
    .sort((a, b) => b.units_sold - a.units_sold || a.label.localeCompare(b.label))
    .slice(0, 4),
)
const hasDiscountCodes = computed(() => Boolean(props.details?.discounts?.length))
const discounts = computed(() =>
  (props.details?.discounts || [])
    .filter((discount) => Number(discount.orders) > 0)
    .sort((a, b) => b.orders - a.orders || a.code.localeCompare(b.code))
    .slice(0, 4),
)
const maxDiscountOrders = computed(() =>
  Math.max(0, ...discounts.value.map((discount) => discount.orders)),
)
const discountLimit = (discount) => {
  const limit = Number(discount.usage_limit)
  return Number.isSafeInteger(limit) && limit > 0 ? limit : null
}
const discountCount = (discount) => {
  const sold = `${number(discount.orders)} ${discount.orders === 1 ? 'sale' : 'sales'}`
  if (discount.usage_limit === null) return `${sold} \u00b7 Unlimited uses`
  if (discount.remaining_uses != null)
    return `${sold} \u00b7 ${number(discount.remaining_uses)} ${discount.remaining_uses === 1 ? 'use' : 'uses'} left`
  return `${sold} \u00b7 Uses left not available`
}
const discountWidth = (discount) => {
  const maximum = discountLimit(discount) ?? maxDiscountOrders.value
  return `${maximum > 0 ? Math.max(0, Math.min(100, (discount.orders / maximum) * 100)) : 0}%`
}
const sourceWidth = (count) =>
  `${total.value > 0 ? Math.max(0, Math.min(100, (count / total.value) * 100)) : 0}%`
const periodLabel = computed(() => {
  const range = props.details?.period
  if (!range?.from || !range?.until) return ''
  const from = new Date(`${range.from}T12:00:00Z`)
  const until = new Date(`${range.until}T12:00:00Z`)
  if (!Number.isFinite(from.getTime()) || !Number.isFinite(until.getTime())) return ''
  const format = (date, year) =>
    new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      ...(year ? { year: 'numeric' } : {}),
      timeZone: 'UTC',
    }).format(date)
  if (range.from === range.until) return format(until, true)
  return `${format(from, from.getUTCFullYear() !== until.getUTCFullYear())} – ${format(until, true)}`
})
</script>

<template>
  <article
    class="panel weekly-snapshot overview-section-card"
    aria-labelledby="weekly-snapshot-title"
    :aria-busy="loading"
  >
    <header class="rh-card-heading snapshot-heading overview-section-card-heading">
      <h2 id="weekly-snapshot-title"><AuthenticatedEmoji name="ticket" />{{ title }}</h2>
      <div class="snapshot-filter">
        <label class="snapshot-filter-label" for="snapshot-period">Sales period</label>
        <div class="snapshot-select-wrap">
          <select
            id="snapshot-period"
            class="rh-input snapshot-period"
            :value="selectedWeek"
            @change="emit('select', $event.target.value)"
          >
            <option value="all">All time</option>
            <option v-for="(point, index) in points" :key="point.date" :value="point.date">
              Week {{ index + 1 }}{{ point.date === currentWeek ? ' (This week)' : '' }}
            </option>
          </select>
          <svg
            class="snapshot-filter-arrow"
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            aria-hidden="true"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </div>
      </div>
    </header>
    <div class="overview-section-card-body">
      <div v-if="error" role="alert" class="snapshot-error">
        <p>{{ error }}</p>
        <button
          type="button"
          class="rh-button rh-button-stroke"
          @click="emit('select', selectedWeek)"
        >
          Try again
        </button>
      </div>
      <div v-else class="snapshot-cards">
        <div class="snapshot-summary">
          <section
            class="panel snapshot-card snapshot-metric"
            :aria-label="isFree ? 'Places registered' : 'Tickets sold'"
          >
            <p>{{ isFree ? 'Places registered' : 'Tickets sold' }}</p>
            <SkeletonBlock v-if="loading" shape="value" />
            <strong
              v-else
              class="snapshot-number"
              :class="{ 'snapshot-number--unavailable': total == null }"
              ><MoneyAmount :text="total == null ? 'Not available' : number(total)" fit
            /></strong>
            <p v-if="!loading && comparison" class="snapshot-week-status">
              {{ comparison }}
            </p>
            <template v-if="!loading && moneyLabel"
              ><p>From ticket sales</p>
              <strong class="snapshot-revenue"><MoneyAmount :text="moneyLabel" fit /></strong
            ></template>
            <div class="snapshot-period-label">
              <SkeletonBlock v-if="loading" shape="label" />
              <p v-else-if="periodLabel">{{ periodLabel }}</p>
            </div>
          </section>
        </div>
        <section
          v-if="loading || hasDiscountCodes"
          class="panel snapshot-card"
          aria-labelledby="snapshot-discounts-title"
        >
          <header class="rh-card-heading rh-card-heading--stacked snapshot-card-heading">
            <h4 id="snapshot-discounts-title">
              <AuthenticatedEmoji name="discount" />Sales with your discount codes
            </h4>
          </header>
          <div
            class="snapshot-card-body"
            :class="{ 'snapshot-card-body--empty': !loading && !discounts.length }"
          >
            <table
              v-if="loading || discounts.length"
              class="snapshot-table"
              aria-labelledby="snapshot-discounts-title"
            >
              <SkeletonTableRows v-if="loading" :columns="2" :rows="3" />
              <tbody v-else>
                <tr v-for="discount in discounts" :key="discount.code">
                  <th scope="row" class="snapshot-row-label">
                    {{ discount.name || discount.partner || discount.code
                    }}<small v-if="discount.name || discount.partner">{{ discount.code }}</small>
                  </th>
                  <td class="snapshot-meter">
                    <span class="snapshot-track" aria-hidden="true"
                      ><span :style="{ width: discountWidth(discount) }"></span
                    ></span>
                    <span class="snapshot-count">{{ discountCount(discount) }}</span>
                  </td>
                </tr>
              </tbody>
            </table>
            <div v-else class="snapshot-empty">
              <p>
                {{
                  hasDiscountCodes
                    ? 'No discount codes were used for this period.'
                    : 'You have no discount codes yet.'
                }}
              </p>
              <a
                :href="hasDiscountCodes ? discountsHref : createDiscountHref"
                class="snapshot-link"
                @click="followLink($event, hasDiscountCodes ? 'view-discounts' : 'create-discount')"
              >
                <PlusIcon
                  v-if="!hasDiscountCodes"
                  class="overview-action-icon"
                  aria-hidden="true"
                />
                {{ hasDiscountCodes ? 'View discount codes' : 'Create discount code' }}
                <ArrowRightIcon
                  v-if="hasDiscountCodes"
                  class="overview-action-icon"
                  aria-hidden="true"
                />
              </a>
            </div>
            <a
              v-if="!loading && discounts.length"
              :href="discountsHref"
              class="snapshot-link"
              @click="followLink($event, 'view-discounts')"
            >
              View discount codes<ArrowRightIcon class="overview-action-icon" aria-hidden="true" />
            </a>
          </div>
        </section>
        <section
          v-if="loading || hasSharingLinks || sources.length"
          class="panel snapshot-card"
          aria-labelledby="snapshot-sources-title"
        >
          <header class="rh-card-heading rh-card-heading--stacked snapshot-card-heading">
            <h4 id="snapshot-sources-title">
              <AuthenticatedEmoji name="link" />
              {{
                isFree ? 'Places registered through your links' : 'Tickets sold through your links'
              }}
            </h4>
          </header>
          <div
            class="snapshot-card-body"
            :class="{ 'snapshot-card-body--empty': !loading && !sources.length }"
          >
            <table
              v-if="loading || sources.length"
              class="snapshot-table"
              aria-labelledby="snapshot-sources-title"
            >
              <SkeletonTableRows v-if="loading" :columns="2" :rows="3" />
              <tbody v-else>
                <tr v-for="(source, index) in sources" :key="index">
                  <th scope="row" class="snapshot-row-label">{{ source.label }}</th>
                  <td class="snapshot-meter">
                    <span class="snapshot-track" aria-hidden="true"
                      ><span :style="{ width: sourceWidth(source.units_sold) }"></span
                    ></span>
                    <span class="snapshot-count">
                      {{ number(source.units_sold) }} {{ isFree ? 'registered' : 'sold' }}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
            <div v-else class="snapshot-empty">
              <p>
                {{
                  hasSharingLinks
                    ? isFree
                      ? 'No registrations from your links this period.'
                      : 'No sales from your links this period.'
                    : isFree
                      ? 'No links yet. Create one to track registrations.'
                      : 'No links yet. Create one to track sales.'
                }}
              </p>
              <a
                :href="sharingLinksHref"
                class="snapshot-link"
                @click="followLink($event, hasSharingLinks ? 'view-links' : 'create-link')"
              >
                <PlusIcon v-if="!hasSharingLinks" class="overview-action-icon" aria-hidden="true" />
                {{ hasSharingLinks ? 'View sharing links' : 'Create sharing link' }}
                <ArrowRightIcon
                  v-if="hasSharingLinks"
                  class="overview-action-icon"
                  aria-hidden="true"
                />
              </a>
            </div>
            <a
              v-if="!loading && sources.length"
              :href="sharingLinksHref"
              class="snapshot-link"
              @click="followLink($event, 'view-links')"
            >
              View sharing links<ArrowRightIcon class="overview-action-icon" aria-hidden="true" />
            </a>
          </div>
        </section>
      </div>
      <a
        v-if="purchasesHref"
        :href="purchasesHref"
        class="snapshot-link"
        @click="followLink($event, 'view-purchases')"
        >{{ selectedWeek === 'all' ? 'View purchases' : 'View purchases for this week'
        }}<ArrowRightIcon class="overview-action-icon" aria-hidden="true"
      /></a>
      <p class="snapshot-sr" role="status">
        {{
          loading
            ? 'Getting your sales stats...'
            : error
              ? ''
              : `${title}. ${periodLabel}. ${total == null ? 'Not available' : number(total)} ${isFree ? 'places registered' : 'tickets sold'}.`
        }}
      </p>
    </div>
  </article>
</template>

<style scoped>
.weekly-snapshot {
  --overview-card-padding: var(--ds-space-24);
}
.snapshot-week-status {
  margin: var(--ds-space-8) 0 0;
  color: var(--ds-color-text-secondary);
  font-size: var(--ds-size-small);
  line-height: 1.5;
}
.snapshot-revenue {
  display: block;
  font-size: var(--ds-size-h2);
  line-height: 1.4;
}
.snapshot-heading {
  gap: var(--ds-space-16);
}
.snapshot-filter {
  display: flex;
  align-items: center;
  gap: var(--ds-space-12);
  flex: 0 0 auto;
  max-width: 100%;
  color: var(--ds-color-text-secondary);
}
.snapshot-filter-label {
  font-size: var(--ds-size-small);
  white-space: nowrap;
}
.snapshot-select-wrap {
  position: relative;
  min-width: 0;
}
#app .event-workspace .weekly-snapshot .snapshot-period {
  appearance: none;
  height: 40px;
  min-height: 40px;
  padding-block: 0;
  padding-inline-start: var(--ds-space-12);
  border: 1px solid var(--ds-color-border-control);
  border-radius: var(--ds-radius-control);
  font-size: var(--ds-size-small);
  font-weight: var(--ds-weight-medium);
  max-width: 100%;
  padding-inline-end: var(--ds-space-32);
  background: var(--ds-color-surface);
  color: var(--ds-color-text);
  cursor: pointer;
}
#app .event-workspace .weekly-snapshot .snapshot-period:hover {
  border-color: var(--ds-color-text);
}
#app .event-workspace .weekly-snapshot .snapshot-period:hover + .snapshot-filter-arrow {
  color: var(--ds-color-text-secondary);
}
.snapshot-period option {
  background: var(--ds-color-surface);
  color: var(--ds-color-text);
}
.snapshot-filter-arrow {
  position: absolute;
  right: var(--ds-space-12);
  top: 50%;
  transform: translateY(-50%);
  pointer-events: none;
}
.snapshot-period:focus-visible {
  outline: 1px solid var(--ds-color-brand);
  outline-offset: 2px;
}
.snapshot-period-label {
  min-height: 20px;
  margin-top: var(--ds-space-12);
  color: var(--ds-color-text-secondary);
  font-size: var(--ds-size-small);
}
#app .weekly-snapshot .snapshot-period-label p {
  margin: 0;
  font-size: var(--ds-size-small) !important;
  line-height: 1.5 !important;
  white-space: normal;
  overflow-wrap: anywhere;
}
.snapshot-summary {
  min-width: 0;
  display: flex;
}
.snapshot-summary > .snapshot-metric {
  width: 100%;
  box-sizing: border-box;
}
.snapshot-cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
  gap: var(--rh-auth-card-gap, var(--ds-rhythm-card-gap));
  align-items: start;
}
.snapshot-card {
  min-width: 0;
  padding: 0;
  border: 1px solid var(--ds-color-border-card);
  border-radius: var(--ds-radius-card);
  background: var(--ds-color-surface);
  box-shadow: var(--ds-shadow-card);
}
.snapshot-card-heading {
  padding-inline: var(--overview-card-padding, var(--ds-rhythm-card-padding));
  border-radius: var(--ds-radius-card) var(--ds-radius-card) 0 0;
}
.snapshot-card-body {
  display: grid;
  align-content: start;
  justify-items: start;
  gap: var(--ds-space-16);
  padding: var(--overview-card-padding, var(--ds-rhythm-card-padding));
}
.snapshot-card-body--empty {
  padding-block: var(--ds-space-16);
  align-content: start;
}
.weekly-snapshot .snapshot-metric {
  background: var(--ds-color-action);
  color: var(--ds-color-on-action);
  min-height: 140px;
  padding: var(--overview-card-padding, var(--ds-rhythm-card-padding));
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: var(--ds-space-4);
}
.snapshot-metric .snapshot-number {
  font-size: 40px;
  font-weight: var(--ds-weight-semibold);
  line-height: 1.1;
  letter-spacing: -0.04em;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}
.snapshot-metric p {
  font-weight: var(--ds-weight-semibold);
  color: var(--ds-color-on-action);
  margin: 0;
}
.snapshot-table {
  width: 100%;
  min-width: 0;
  max-width: 100%;
  table-layout: fixed;
  margin: 0;
  border-collapse: collapse;
  font-size: var(--ds-size-small);
}
.snapshot-card .snapshot-row-label {
  width: 44%;
  color: var(--ds-color-text);
  font: inherit;
  font-weight: var(--ds-weight-medium);
  text-transform: none;
  letter-spacing: normal;
  white-space: normal;
}
.snapshot-count {
  display: block;
  margin-top: var(--ds-space-8);
  font-weight: var(--ds-weight-semibold);
  font-variant-numeric: tabular-nums;
  white-space: normal;
}
.snapshot-card :is(th, td) {
  padding-inline: 0;
  box-sizing: border-box;
  text-align: left;
  vertical-align: middle;
  border-bottom: 1px solid var(--overview-stroke, var(--ds-color-border));
  overflow-wrap: anywhere;
}
#app .event-workspace .weekly-snapshot .snapshot-table :is(th, td) {
  padding-top: var(--ds-space-20);
  padding-bottom: var(--ds-space-20);
}
.snapshot-card :is(th, td):last-child {
  padding-left: var(--ds-space-16);
  text-align: left;
}
.snapshot-card tbody tr:last-child :is(th, td) {
  border-bottom: 0;
}
.snapshot-card small {
  display: block;
  color: var(--ds-color-text-secondary);
}
.snapshot-card td.snapshot-meter {
  width: 56%;
  padding-inline: var(--ds-space-16) 0;
}
.snapshot-track {
  display: block;
  height: 6px;
  border-radius: var(--ds-radius-control);
  background: color-mix(in srgb, var(--ds-color-text) 10%, transparent);
  overflow: hidden;
}
.snapshot-track > span {
  display: block;
  height: 100%;
  background: var(--ds-color-brand-accent);
  border-radius: inherit;
}
.snapshot-empty {
  display: grid;
  justify-items: start;
  gap: var(--ds-space-16);
}
#app .weekly-snapshot :is(.snapshot-card-body, .snapshot-period-label, .snapshot-metric) p {
  margin: 0 !important;
}
.snapshot-link {
  display: inline-flex;
  align-items: center;
  gap: var(--ds-space-8);
  min-height: 44px;
  color: var(--ds-color-brand);
  font-size: var(--ds-size-small);
  font-weight: var(--ds-weight-medium);
  text-decoration: none;
  text-decoration-thickness: 1px;
  text-underline-offset: 3px;
}
.snapshot-link:hover {
  color: var(--ds-color-brand-hover);
  text-decoration: underline;
}
.snapshot-link:focus-visible {
  outline: 2px solid var(--ds-color-brand);
  outline-offset: 4px;
}
.snapshot-error {
  display: grid;
  gap: var(--ds-space-16);
  justify-items: start;
}
.snapshot-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
@media (max-width: 1000px) {
  .snapshot-cards {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .snapshot-summary {
    grid-column: 1 / -1;
    max-width: none;
  }
}
@media (max-width: 600px) {
  .weekly-snapshot {
    --overview-card-padding: var(--ds-space-16);
  }
  .snapshot-cards {
    grid-template-columns: minmax(0, 1fr);
  }
  .snapshot-summary {
    grid-column: auto;
  }
  #app .event-workspace .weekly-snapshot .snapshot-period {
    min-height: 44px;
  }
}
</style>
