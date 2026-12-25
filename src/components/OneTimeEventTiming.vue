<script setup>
import { onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import ScheduleDatePicker from './recurring/ScheduleDatePicker.vue'
import ScheduleTimeDropdown from './recurring/ScheduleTimeDropdown.vue'
import {
  fromLocalDateTimeString,
  isAfterOrEqual,
  toLocalDateTimeString,
} from '@/utils/eventDateTime'

const props = defineProps({
  startsAt: { type: Date, default: null },
  endsAt: { type: Date, default: null },
  minimumStart: { type: Date, default: null },
  minimumEnd: { type: Date, default: null },
  startError: String,
  endError: String,
})
const emit = defineEmits(['update:startsAt', 'update:endsAt'])
const route = useRoute()
const root = ref(null)
const openControl = ref('')
const fields = reactive({ start: parts(props.startsAt), end: parts(props.endsAt) })
const messages = reactive({ start: '', end: '' })
const pendingValues = { start: undefined, end: undefined }

function parts(value) {
  const local = toLocalDateTimeString(value)
  return { date: local?.slice(0, 10) || '', time: local?.slice(11, 16) || '' }
}

function sync(side, value) {
  if (pendingValues[side] === value) {
    pendingValues[side] = undefined
    return
  }
  fields[side] = parts(value)
  messages[side] = ''
}

watch(
  () => props.startsAt,
  (value) => sync('start', value),
)
watch(
  () => props.endsAt,
  (value) => sync('end', value),
)
watch(
  () => route.fullPath,
  () => {
    openControl.value = ''
  },
)

function minimum(side) {
  return side === 'start' ? props.minimumStart : props.minimumEnd
}

function minimumDate(side) {
  return toLocalDateTimeString(minimum(side))?.slice(0, 10) || undefined
}

function minimumTime(side) {
  return fields[side].date === minimumDate(side)
    ? toLocalDateTimeString(minimum(side))?.slice(11, 16)
    : undefined
}

function update(side, field, value) {
  fields[side][field] = value
  openControl.value = ''
  messages[side] = ''
  const { date, time } = fields[side]
  // Partial selections stay in the controls until both pieces are chosen.
  if (!date || !time) return publish(side, null)
  const next = fromLocalDateTimeString(`${date}T${time}:00`)
  const limit = minimum(side)
  if (!next || (limit && !isAfterOrEqual(next, limit))) {
    messages[side] =
      side === 'start'
        ? 'Choose a start time at least 30 minutes from now.'
        : 'End time must be after the start time.'
    return publish(side, null)
  }
  publish(side, next)
}

function publish(side, value) {
  pendingValues[side] = value
  emit(side === 'start' ? 'update:startsAt' : 'update:endsAt', value)
}

function toggle(key) {
  openControl.value = openControl.value === key ? '' : key
}

function outside(event) {
  if (!root.value?.contains(event.target)) openControl.value = ''
}

onMounted(() => document.addEventListener('pointerdown', outside))
onBeforeUnmount(() => document.removeEventListener('pointerdown', outside))
</script>

<template>
  <section ref="root" class="rh-schedule one-time-timing" aria-label="Event dates and times">
    <div class="schedule-inline-fields">
      <div
        v-for="side in ['start', 'end']"
        :key="side"
        :class="`schedule-timing-${side}`"
        :data-error-key="side === 'start' ? 'startsAt' : 'endsAt'"
      >
        <ScheduleDatePicker
          :model-value="fields[side].date"
          :label="side === 'start' ? 'Start date' : 'End date'"
          :minimum="minimumDate(side)"
          :open="openControl === `${side}-date`"
          @toggle="toggle(`${side}-date`)"
          @update:model-value="update(side, 'date', $event)"
        />
        <ScheduleTimeDropdown
          :model-value="fields[side].time"
          :label="side === 'start' ? 'Start time' : 'End time'"
          :minimum="minimumTime(side)"
          :anchor="side === 'end' ? fields.start.time : undefined"
          :open="openControl === `${side}-time`"
          @toggle="toggle(`${side}-time`)"
          @update:model-value="update(side, 'time', $event)"
        />
        <p
          v-if="messages[side] || (side === 'start' ? startError : endError)"
          class="schedule-error"
          role="alert"
        >
          {{ messages[side] || (side === 'start' ? startError : endError) }}
        </p>
      </div>
    </div>
  </section>
</template>

<style src="@/styles/recurring-schedule.css"></style>
