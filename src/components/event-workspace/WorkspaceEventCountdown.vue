<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AuthenticatedEmoji from '@/components/AuthenticatedEmoji.vue'
import { eventCountdown, eventTiming, overviewEventDate } from './overviewModel'

const props = defineProps({
  event: { type: Object, required: true },
  compact: Boolean,
  badge: Boolean,
})
const emit = defineEmits(['tick'])
const now = ref(Date.now())
const countdown = computed(() => eventCountdown(props.event, now.value))
const dateLabel = computed(() => overviewEventDate(props.event))
const message = computed(() => eventTiming(props.event, now.value).label)
const compactMessage = message
let timer
let mounted = false

function syncClock() {
  clearTimeout(timer)
  now.value = Date.now()
  emit('tick', now.value)
  if (!mounted || document.hidden) return
  const state = countdown.value.state
  if (!['upcoming', 'live'].includes(state)) return
  // Minute boundaries are relative to the event's exact start, not the device's wall clock.
  const end = Date.parse(props.event.timing?.ends_at || props.event.ends_at)
  const transition =
    state === 'upcoming'
      ? countdown.value.remaining
      : Number.isFinite(end)
        ? end - now.value
        : 60000
  const next = Math.min(transition, 60000 - (now.value % 60000))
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
  <span v-if="compact && badge" class="status"
    ><i class="dot" aria-hidden="true"></i>{{ compactMessage }}</span
  >
  <p v-else-if="compact" class="overview-banner-countdown">{{ compactMessage }}</p>
  <article
    v-else
    class="overview-plan-card overview-countdown"
    aria-labelledby="overview-countdown-title"
  >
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
