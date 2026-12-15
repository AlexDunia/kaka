<script setup>
import { computed } from 'vue'
import WorkspaceCopyButton from './WorkspaceCopyButton.vue'
import { pngIconUrl } from '@/constants/pngIcons'
import { visitDate } from './attendeesModel'
import { guestName, guestArrival } from './saleDetailsCopy'

const props = defineProps({
  guest: Object,
  order: Object,
  model: Object,
  free: Boolean,
  timezone: String,
  historyHref: String,
  door: Boolean,
  hideHeading: Boolean,
})
defineEmits(['edit', 'resend', 'alert', 'history', 'notify', 'scan'])
const label = computed(() => guestName(props.guest))
const state = computed(() => guestArrival(props.guest))
const fields = computed(() => [
  ['Full name', props.guest.originalName?.trim() || 'Not provided yet', 'user'],
  ['Email address', props.guest.email || 'Not provided yet', 'message'],
  ['Their ticket', props.guest.type || 'Not available', 'ticket'],
  ['Ticket number', props.guest.ticketPublicId || 'Not available', 'qr'],
  [
    'Ticket status',
    { valid: 'Valid', refunded: 'Refunded', void: 'Cancelled', refund_pending: 'Refund pending' }[
      props.guest.ticket?.status
    ] || 'Not available',
    'check',
  ],
  [props.free ? 'Registered by' : 'Who bought it', props.order?.buyer || 'Not available', 'people'],
])
const alert = computed(() => props.model.alerts.value[props.guest.id])
const stamp = (field) => {
  if (!Object.hasOwn(props.guest, field) || props.guest.entries == null) return 'Not available'
  const value = props.guest[field]
  if (!value)
    return field === 'last_check_in_at' && props.guest.entries > 0 ? 'Not available' : 'None yet'
  return `${visitDate(value, props.timezone)}, ${visitDate(value, props.timezone, true)}`
}
</script>
<template>
  <section
    class="rh-v25-guest-section"
    :class="{ 'rh-door-guest': door }"
    :id="`rh-v25-guest-${guest.id}`"
    :data-ticket-id="guest.id"
    data-v25-guest-section
    :aria-label="`More about ${label}`"
  >
    <article class="rh-module rh-v25-info-card">
      <div v-if="!hideHeading" class="rh-v25-card-header rh-card-heading">
        <h3><img class="icon" :src="pngIconUrl('user')" alt="" />More about {{ label }}</h3>
      </div>
      <div class="rh-purchase-guest-content">
        <div class="rh-purchase-person-details">
          <div class="rh-v25-fields">
            <div v-for="[label, value, icon] in fields" :key="label">
              <span><img class="icon" :src="pngIconUrl(icon)" alt="" />{{ label }}</span>
              <div
                v-if="['Email address', 'Ticket number', 'Guest number'].includes(label)"
                class="rh28-email-line"
              >
                <strong>{{ value }}</strong
                ><WorkspaceCopyButton
                  v-if="!['Not provided yet', 'Not available'].includes(value)"
                  :value="value"
                  :label="`Copy ${label.toLowerCase()}`"
                  @notify="
                    $emit(
                      'notify',
                      $event === 'Copied to your clipboard.'
                        ? label === 'Email address'
                          ? 'Email copied'
                          : label === 'Ticket number'
                            ? 'Ticket number copied'
                            : 'Guest number copied'
                        : $event,
                    )
                  "
                />
              </div>
              <strong v-else>{{ value }}</strong>
            </div>
          </div>
          <div class="rh-v25-actions">
            <button type="button" class="rh-v25-action" @click="$emit('edit', guest)">
              Edit guest details</button
            ><button type="button" class="rh-v25-action" @click="$emit('resend', guest)">
              Resend ticket
            </button>
          </div>
        </div>
        <section class="rh-v25-arrival-card" aria-label="Guest arrival">
          <div class="rh-v25-card-header rh-card-heading rh-card-heading--plain">
            <h3><img class="icon" :src="pngIconUrl('door')" alt="" />Has {{ label }} arrived?</h3>
          </div>
          <div
            class="rh-v25-arrival-status"
            :class="{ 'is-inside': model.inside(guest.id), 'is-left': state === 'Checked out' }"
            role="status"
          >
            <span
              class="rh-v23-signal"
              :class="{ 'is-pulsing': model.inside(guest.id) }"
              aria-hidden="true"
              ><i /></span
            ><strong>{{ state }}</strong>
          </div>
          <div class="rh-v25-arrival-facts">
            <div>
              <span>Last check-in</span><strong>{{ stamp('last_check_in_at') }}</strong>
            </div>
            <div>
              <span>Last check-out</span><strong>{{ stamp('last_check_out_at') }}</strong>
            </div>
          </div>
          <div class="rh-v25-actions rh-v25-arrival-actions">
            <button v-if="door" type="button" class="rh-v25-action" @click="$emit('scan')">
              Scan ticket for entry or exit
            </button>
            <a class="rh-v25-action" :href="historyHref" @click.prevent="$emit('history', guest)"
              >View check-in history</a
            >
          </div>
          <p v-if="alert && !model.everArrived(guest.id)" class="rh-v25-alert-saved">
            Arrival alert saved for
            {{ [alert.self, alert.teammate].filter(Boolean).join(' and ') }}. Email alerts aren’t
            connected yet.
          </p>
        </section>
      </div>
    </article>
  </section>
</template>

<style scoped>
.event-workspace [data-route='purchase'] .rh-door-guest .rh-purchase-guest-content {
  grid-template-columns: minmax(0, 1fr);
}
.event-workspace [data-route='purchase'] .rh-door-guest .rh-v25-arrival-card {
  padding: var(--ds-space-24) 0 0;
  border-left: 0;
  border-top: 1px solid var(--ds-color-border);
}
.rh-v25-card-header h3,
.rh-v25-fields > div > span {
  display: flex;
  align-items: center;
  gap: var(--ds-space-8);
}
</style>
