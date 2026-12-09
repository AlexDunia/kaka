<script setup>
import MoneyAmount from '@/components/MoneyAmount.vue'
import { computed } from 'vue'
import { formatMoneyMinor } from '@/utils/dashboardFormat'
import WorkspaceCopyButton from './WorkspaceCopyButton.vue'
import WorkspaceDiscountIcon from './WorkspaceDiscountIcon.vue'
import WorkspaceDiscountGuests from './WorkspaceDiscountGuests.vue'
const props = defineProps({
  item: Object,
  eventId: [String, Number],
  codeStatus: Function,
  eligibleLabels: Function,
  amount: Function,
})
defineEmits(['action', 'notify', 'navigate'])
const state = computed(() => (props.item ? props.codeStatus(props.item) : ''))
const reportMoney = (value) =>
  value == null
    ? 'Not yet known'
    : formatMoneyMinor(value, props.item.currency, { fractionDigits: 2 })
const used = computed(() => Math.max(0, Number(props.item?.used) || 0))
const reserved = computed(() => Math.max(0, Number(props.item?.reserved) || 0))
const remaining = computed(() => props.item?.remaining_uses ?? null)
const status = {
  available: ['Ready for guests', 'Guests can use your code when they buy tickets.'],
  paused: ['Paused for now', 'Your code is saved, but guests cannot use it while paused.'],
  scheduled: ['Starting later', 'Your code will open on the date you chose.'],
  expired: ['Offer ended', 'The end date for your code has passed.'],
  'used-up': ['All uses taken', 'Your code has reached the limit you set.'],
}
const statusText = computed(() =>
  state.value === 'available' && remaining.value === 0 && reserved.value > 0
    ? ['Checkout in progress', 'Your remaining uses are held while guests finish checkout.']
    : status[state.value],
)
</script>
<template>
  <section
    class="rh-screen rh35-detail"
    data-route="discount-detail"
    aria-labelledby="rh35-detail-title"
  >
    <div v-if="item" id="rh35-detail-content">
      <div class="rh35-code-hero rh-discount-identity">
        <div>
          <h1 id="rh35-detail-title">
            {{ item.name || item.code }}
          </h1>
          <p v-if="item.partner" class="rh-discount-partner">
            <span>With</span>
            <span class="rh-discount-partner-name"
              ><WorkspaceDiscountIcon name="check" :size="18" />{{ item.partner }}</span
            >
          </p>
          <div class="rh-discount-code-line">
            <strong>{{ item.code }}</strong>
            <WorkspaceCopyButton
              compact
              button-class="rh35-copy-code"
              text="Copy code"
              :value="item.code"
              label="Copy discount code"
              @notify="$emit('notify', $event)"
            />
          </div>
          <p>
            Your code gives guests <MoneyAmount :text="amount(item)" /> on
            {{
              item.eligible.includes('all') ? 'all ticket types' : eligibleLabels(item.eligible)
            }}.
          </p>
        </div>
        <div class="rh35-code-hero-actions">
          <button type="button" @click="$emit('action', item)">Edit discount</button>
        </div>
      </div>
      <div class="rh35-detail-stats">
        <article>
          <span><WorkspaceDiscountIcon name="chart" />Purchases with your code</span
          ><strong>{{ used }}</strong
          ><small>{{
            used === 0
              ? 'Your first purchase with this code will appear here.'
              : `${used} ${used === 1 ? 'order used' : 'orders used'} your discount.`
          }}</small>
          <small v-if="item.report"
            >{{ item.report.product_units }} tickets purchased ·
            {{ item.report.discounted_product_units }} received a discount</small
          >
          <small v-if="item.report"
            >Discounts given: {{ reportMoney(item.report.discounts_minor) }} · Ticket revenue after
            refunds: {{ reportMoney(item.report.ticket_revenue_minor) }}</small
          >
        </article>
        <article>
          <span><WorkspaceDiscountIcon name="ticket" />Uses left for your code</span
          ><strong>{{ remaining ?? 'Not yet known' }}</strong
          ><small>{{
            reserved
              ? `${reserved} ${reserved === 1 ? 'use is' : 'uses are'} held while checkout finishes.`
              : 'Before your code reaches its limit.'
          }}</small>
        </article>
        <article>
          <span
            ><WorkspaceDiscountIcon
              :name="
                {
                  available: 'check',
                  paused: 'pause',
                  scheduled: 'clock',
                  expired: 'calendar',
                  'used-up': 'minus',
                }[state] || 'info'
              "
            />Your code right now</span
          ><strong class="rh35-stat-word">{{ statusText?.[0] }}</strong
          ><small>{{ statusText?.[1] }}</small>
        </article>
      </div>
      <WorkspaceDiscountGuests
        :event-id="eventId"
        :discount="item"
        @navigate="$emit('navigate', $event)"
      />
      <section class="rh35-detail-panel">
        <div class="rh-card-heading rh-card-heading--stacked rh-card-heading--inset">
          <h2><WorkspaceDiscountIcon name="info" />How your discount is set up</h2>
        </div>
        <dl class="rh35-facts">
          <div>
            <dt>Your guests save</dt>
            <dd><MoneyAmount :text="amount(item)" /></dd>
          </div>
          <div>
            <dt>Tickets they can use it for</dt>
            <dd>{{ eligibleLabels(item.eligible) }}</dd>
          </div>
          <div>
            <dt>Guests can use this code from</dt>
            <dd>{{ item.start || 'Available immediately' }}</dd>
          </div>
          <div>
            <dt>Last day to use it</dt>
            <dd>{{ item.end || 'No end date set' }}</dd>
          </div>
        </dl>
      </section>
    </div>
    <p v-else class="rh-note" role="alert">
      We couldn't find this discount. Return to Discounts and try again.
    </p>
  </section>
</template>
<style scoped>
.rh-discount-identity h1 {
  display: flex;
  align-items: center;
  gap: var(--ds-space-8);
  margin: 0;
  font-size: var(--ds-size-h3);
  font-weight: var(--ds-weight-semibold);
}
.rh-discount-identity .rh-discount-partner {
  margin: var(--ds-space-8) 0;
}
.rh-discount-code-line {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--ds-space-12);
  margin: var(--ds-space-12) 0;
}
.rh-discount-code-line > strong {
  font-size: var(--ds-size-h4);
  overflow-wrap: anywhere;
}
</style>
