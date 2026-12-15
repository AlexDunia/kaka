<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AuthenticatedEmoji from '@/components/AuthenticatedEmoji.vue'
import { eventCountdown, overviewEventDate } from './overviewModel'

const props = defineProps({ event: { type: Object, required: true } })
const now = ref(Date.now())
const countdown = computed(() => eventCountdown(props.event, now.value))
const dateLabel = computed(() => overviewEventDate(props.event))
const message = computed(
  () =>
    ({
      draft: 'Your event is a draft',
      live: 'Your event has started',
      ended: 'Your event has ended',
      unknown: 'Start time not available',
    })[countdown.value.state],
)
let timer
let mounted = false

function syncClock() {
  clearTimeout(timer)
  now.value = Date.now()
  if (!mounted || document.hidden) return
  const state = countdown.value.state
  if (!['upcoming', 'live'].includes(state)) return
  // Minute boundaries are relative to the event's exact start, not the device's wall clock.
  const next =
    state === 'upcoming'
      ? countdown.value.remaining % 60000 || 60000
      : Date.parse(props.event.ends_at) - now.value
  if (state === 'live' && !Number.isFinite(next)) return
  timer = setTimeout(syncClock, Math.max(50, Math.min(60000, next)))
}
watch(
  () => [
    props.event.id,
    props.event.starts_at,
    props.event.ends_at,
    props.event.phase,
    props.event.status,
  ],
  syncClock,
)
onMounted(() => {
  mounted = true
  document.addEventListener('visibilitychange', syncClock)
  window.addEventListener('focus', syncClock)
  syncClock()
})
onBeforeUnmount(() => {
  mounted = false
  clearTimeout(timer)
  document.removeEventListener('visibilitychange', syncClock)
  window.removeEventListener('focus', syncClock)
})
</script>

<template>
  <article class="overview-plan-card overview-countdown" aria-labelledby="overview-countdown-title">
    <header class="overview-plan-heading">
      <h2 id="overview-countdown-title"><AuthenticatedEmoji name="clock" />Event countdown</h2>
    </header>
    <div
      v-if="countdown.state === 'upcoming'"
      class="overview-countdown-units"
      :aria-label="`${countdown.days} days, ${countdown.hours} hours, ${countdown.minutes} minutes until your event`"
    >
      <div
        v-for="[label, value] in [
          ['Days', countdown.days],
          ['Hours', countdown.hours],
          ['Minutes', countdown.minutes],
        ]"
        :key="label"
      >
        <strong>{{ String(value).padStart(2, '0') }}</strong
        ><span>{{ label }}</span>
      </div>
    </div>
    <strong v-else class="overview-plan-message">{{ message }}</strong>
    <p class="overview-plan-note">
      {{
        countdown.state === 'unknown' ? 'Add a start date to see your event countdown.' : dateLabel
      }}
    </p>
  </article>
</template>
