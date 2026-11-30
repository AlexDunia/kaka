<script setup>
import { pngIconUrl } from '@/constants/pngIcons'
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'

import { formatMoneyMinor } from '@/utils/dashboardFormat'
import WorkspaceCopyButton from './WorkspaceCopyButton.vue'
import WorkspaceDiscountDetails from './WorkspaceDiscountDetails.vue'
import WorkspaceDiscountIcon from './WorkspaceDiscountIcon.vue'
const props = defineProps({
  overview: Object,
  codes: Array,
  codeStatus: Function,
})
const emit = defineEmits(['notify', 'navigate'])
const route = useRoute()
const detailPage = computed(() => route.query.screen === 'discount')
const detail = computed(() => props.codes.find((code) => code.code === route.query.code))
const notify = (message) => emit('notify', message)
const selected = ref(null),
  dialog = ref(null),
  search = ref(''),
  filter = ref('all')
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
    ? `${formatMoneyMinor(Number(code.value) * 100, props.overview.revenue?.currency || 'NGN')} off`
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
        : 'No additional date restriction'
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
function exportCodes() {
  const rows = [
    [
      'Code',
      'Type',
      'Value',
      'Eligible tickets',
      'Start date',
      'End date',
      'Uses',
      'Max uses',
      'Status',
    ],
    ...props.codes.map((code) => [
      code.code,
      code.type,
      code.value,
      eligibleLabels(code.eligible),
      code.start || '',
      code.end || '',
      code.used,
      code.limit,
      labels[props.codeStatus(code)],
    ]),
  ]
  const csv = rows
    .map((row) => row.map((value) => '"' + String(value).replace(/"/g, '""') + '"').join(','))
    .join('\r\n')
  const url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' })),
    link = document.createElement('a')
  link.href = url
  link.download = 'rushhour-discount-codes.csv'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 500)
  notify('Discount codes exported.')
}
</script>

<template>
  <WorkspaceDiscountDetails
    v-if="detailPage"
    :item="detail"
    :code-status="codeStatus"
    :eligible-labels="eligibleLabels"
    :amount="amount"
    @back="$emit('navigate', { view: 'promo' })"
    @action="codeAction"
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
      <div>
        <span class="rh-eyebrow">GROW SALES / DISCOUNT CODES</span>
        <h1 id="rh-discounts-title" class="rh-d13-icon-heading">
          <WorkspaceDiscountIcon name="discount" :size="28" /><span
            >Give your buyers a discount</span
          >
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
    <div aria-label="Discount code summary" class="rh-summary-grid rh-d13-metrics">
      <article class="rh-summary-card">
        <span class="rh-d13-metric-label"
          ><img
            :src="pngIconUrl('discount')"
            width="20"
            height="20"
            alt=""
            aria-hidden="true"
          />Codes you've created</span
        ><strong id="rh-code-total">{{ codes.length }}</strong
        ><small>Discount codes on this page</small>
      </article>
      <article class="rh-summary-card">
        <span class="rh-d13-metric-label"
          ><img :src="pngIconUrl('check')" width="20" height="20" alt="" aria-hidden="true" />Codes
          ready to use</span
        ><strong id="rh-code-active">{{
          codes.filter((code) => codeStatus(code) === 'available').length
        }}</strong
        ><small>Available codes on this page</small>
      </article>
      <article class="rh-summary-card">
        <span class="rh-d13-metric-label"
          ><img :src="pngIconUrl('chart')" width="20" height="20" alt="" aria-hidden="true" />Times
          used</span
        ><strong id="rh-code-uses">{{
          codes.reduce((sum, code) => sum + Number(code.used || 0), 0)
        }}</strong
        ><small>Uses recorded for codes on this page</small>
      </article>
    </div>
    <div class="rh-module rh-d13-list">
      <div class="rh-module-title rh-d13-list-head">
        <div>
          <h2><WorkspaceDiscountIcon name="discount" />Your discount codes</h2>
          <p>Your codes are listed here with their usage and current status.</p>
        </div>
        <button
          class="rh-button rh-button-outline rh-d13-export"
          id="rh-d13-export"
          @click="exportCodes"
          type="button"
        >
          Download codes
        </button>
      </div>
      <div class="rh-d13-tools">
        <label class="rh-d13-search"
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
            v-model="search"
            placeholder="Search codes"
            type="search"
        /></label>
        <label class="rh-d13-filter"
          ><span class="rh-d13-sr">Filter discount codes</span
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
      <div class="rh-d13-mobile-hint" hidden>
        Swipe sideways to see each code’s status and actions
        <span aria-hidden="true"
          ><svg
            width="1em"
            height="1em"
            viewBox="0 0 24 24"
            aria-hidden="true"
            focusable="false"
            style="vertical-align: middle"
          >
            <image :href="pngIconUrl('next')" width="24" height="24" /></svg
        ></span>
      </div>
      <div class="rh-table-scroll rh-d13-table-scroll">
        <table class="rh-data-table rh-d13-table" role="table" aria-label="Your discount codes">
          <thead>
            <tr>
              <th>Code</th>
              <th>Offer</th>
              <th>Eligible tickets</th>
              <th>Orders used / limit</th>
              <th>Status</th>
              <th class="rh-th-action">Actions</th>
            </tr>
          </thead>
          <tbody id="rh-code-rows">
            <tr v-for="code in filtered" :key="code.code" role="row">
              <td role="cell" data-label="Code">
                <strong class="rh-d13-code">{{ code.partner || code.name || code.code }}</strong
                ><span class="rh-d13-code-sub"
                  >{{ code.partner ? `${code.name} · ` : '' }}Code: {{ code.code }}</span
                >
              </td>
              <td role="cell" data-label="Offer">
                <span class="rh-d13-offer">{{ amount(code) }}</span>
              </td>
              <td role="cell" data-label="Tickets">
                {{ eligibleLabels(code.eligible)
                }}<span class="rh-d13-note">{{ dateLabel(code) }}</span>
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
                    compact
                    :value="code.code"
                    :label="`Copy ${code.code}`"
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
    </div>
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
            <strong>Existing uses:</strong> You can’t change the code or discount after use. You can
            change future dates, eligible tickets, and the use limit.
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
  </section>
</template>
<style>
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
