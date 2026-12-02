<script setup>
import { computed } from 'vue'
import WorkspaceCopyButton from './WorkspaceCopyButton.vue'
import { pngIconUrl } from '@/constants/pngIcons'
import { visitDate } from './attendeesModel'

const props = defineProps({
  guest: Object,
  order: Object,
  model: Object,
  free: Boolean,
  timezone: String,
  historyHref: String,
  door: Boolean,
})
defineEmits(['edit', 'resend', 'alert', 'history', 'notify', 'scan'])
const state = computed(() => props.model.guestState(props.guest.id))
const visits = computed(() => props.model.visits(props.guest.id))
const lastEntry = computed(() => [...visits.value].reverse().find((v) => v.kind === 'in'))
const lastExit = computed(() => [...visits.value].reverse().find((v) => v.kind === 'out'))
const fields = computed(() => [
  ['Full name', props.guest.name, 'user'],
  ['Email address', props.guest.email, 'message'],
  ['Ticket', props.guest.type, 'ticket'],
  [
    props.guest.ticketPublicId ? 'Ticket number' : 'Guest number',
    props.guest.ticketPublicId || props.guest.id,
    'qr',
  ],
  ['Ticket status', props.guest.ticket?.status || 'Not available', 'check'],
  [props.free ? 'Registered by' : 'Ticket buyer', props.order?.buyer || 'Not available', 'people'],
])
const alert = computed(() => props.model.alerts.value[props.guest.id])
const stamp = (visit) =>
  visit
    ? `${visitDate(visit.at, props.timezone)}, ${visitDate(visit.at, props.timezone, true)}`
    : ''
</script>
<template>
  <section
    class="rh-v25-guest-section"
    :class="{ 'rh-door-guest': door }"
    :id="`rh-v25-guest-${guest.id}`"
    :data-ticket-id="guest.id"
    data-v25-guest-section
    :aria-label="`Details for ${guest.name}`"
  >
    <article class="rh-module rh-v25-info-card">
      <div class="rh-v25-card-header rh-card-heading">
        <h3><img class="icon" :src="pngIconUrl('user')" alt="" />{{ guest.name }}’s details</h3>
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
                  :value="value"
                  :label="`Copy ${guest.name}’s ${label.toLowerCase()}`"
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
            <h3><img class="icon" :src="pngIconUrl('door')" alt="" />Check-in status</h3>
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
              <span>Latest check-in shown</span
              ><strong>{{
                stamp(lastEntry) ||
                (guest.entries > 0 ? 'View check-in history for the time' : 'No check-in recorded')
              }}</strong>
            </div>
            <div>
              <span>Latest check-out shown</span
              ><strong>{{ stamp(lastExit) || 'No check-out shown on this history page' }}</strong>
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
