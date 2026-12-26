<script setup>
import { onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import ScheduleDatePicker from './recurring/ScheduleDatePicker.vue'
import ScheduleTimeDropdown from './recurring/ScheduleTimeDropdown.vue'
import { shouldAdvanceSchedulePicker } from '@/utils/schedulePickerNavigation'
import { useSchedulePickerOutline } from '@/composables/useSchedulePickerOutline'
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
const pickerOutlineStyle = useSchedulePickerOutline(root, openControl)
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
  if (side === 'start') return minuteBoundary(props.minimumStart)
  const start = timestamp('start')
  return start ? new Date(start.getTime() + 60_000) : minuteBoundary(props.minimumEnd)
}

function minuteBoundary(value) {
  return value ? new Date(Math.ceil(value.getTime() / 60_000) * 60_000) : null
}

function minimumDate(side) {
  const limit = toLocalDateTimeString(minimum(side))?.slice(0, 10)
  if (side === 'end' && fields.start.date) {
    return limit && limit > fields.start.date ? limit : fields.start.date
  }
  return limit || undefined
}

function minimumTime(side) {
  const local = toLocalDateTimeString(minimum(side))
  return fields[side].date === local?.slice(0, 10) ? local.slice(11, 16) : undefined
}

function update(side, field, value) {
  if (field === 'date' && value && value < minimumDate(side)) {
    messages[side] =
      side === 'end'
        ? 'Choose an end date on or after the start date.'
        : 'Choose an available start date.'
    return
  }
  fields[side][field] = value
  messages[side] = ''
  if (side === 'start') revalidateEnd()
  const valid = validate(side)
  if (!shouldAdvanceSchedulePicker()) {
    openControl.value = ''
    return
  }
  if (!valid) {
    openControl.value = `${side}-time`
    return
  }
  const next = {
    'start-date': 'end-date',
    'end-date': 'start-time',
    'start-time': 'end-time',
    'end-time': '',
  }
  openControl.value = value ? next[`${side}-${field}`] : ''
  if (side === 'start' && field === 'time' && value && !fields.end.date)
    openControl.value = 'end-date'
}

function timestamp(side) {
  const { date, time } = fields[side]
  return date && time ? fromLocalDateTimeString(`${date}T${time}:00`) : null
}

function validate(side) {
  const { date, time } = fields[side]
  // Partial selections stay in the controls until both pieces are chosen.
  if (!date || !time) {
    publish(side, null)
    return true
  }
  const next = timestamp(side)
  const limit = minimum(side)
  if (!next || date < minimumDate(side) || (limit && !isAfterOrEqual(next, limit))) {
    messages[side] =
      side === 'start'
        ? 'Choose a start time at least 30 minutes from now.'
        : 'End time must be after the start time.'
    publish(side, null)
    return false
  }
  publish(side, next)
  return true
}

function revalidateEnd() {
  if (fields.end.date && fields.end.date < minimumDate('end')) {
    fields.end.date = ''
    messages.end = 'Choose an end date on or after the start date.'
    publish('end', null)
    return
  }
  const end = timestamp('end')
  const limit = minimum('end')
  if (end && limit && !isAfterOrEqual(end, limit)) {
    fields.end.time = ''
    messages.end = 'Choose an end time after the start time.'
    publish('end', null)
  }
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
  <section
    ref="root"
    class="rh-schedule one-time-timing"
    :class="{ 'has-moving-picker-outline': pickerOutlineStyle }"
    aria-label="Event dates and times"
  >
    <span
      v-if="pickerOutlineStyle"
      class="schedule-picker-outline"
      :style="pickerOutlineStyle"
      aria-hidden="true"
    />
    <div class="schedule-inline-fields">
      <template v-for="field in ['date', 'time']" :key="field"
        ><div
          v-for="side in ['start', 'end']"
          :key="side"
          :class="`schedule-timing-${side}`"
          :data-error-key="side === 'start' ? 'startsAt' : 'endsAt'"
        >
          <ScheduleDatePicker
            v-if="field === 'date'"
            :model-value="fields[side].date"
            :label="side === 'start' ? 'Start date' : 'End date'"
            :minimum="minimumDate(side)"
            :open="openControl === `${side}-date`"
            @toggle="toggle(`${side}-date`)"
            @update:model-value="update(side, 'date', $event)"
          />
          <ScheduleTimeDropdown
            v-else
            :model-value="fields[side].time"
            :label="side === 'start' ? 'Start time' : 'End time'"
            :minimum="minimumTime(side)"
            :anchor="side === 'end' ? fields.start.time : undefined"
            :open="openControl === `${side}-time`"
            @toggle="toggle(`${side}-time`)"
            @update:model-value="update(side, 'time', $event)"
          />
          <p
            v-if="
              field === 'time' && (messages[side] || (side === 'start' ? startError : endError))
            "
            class="schedule-error"
            role="alert"
          >
            {{ messages[side] || (side === 'start' ? startError : endError) }}
          </p>
        </div></template
      >
    </div>
  </section>
</template>

<style src="@/styles/recurring-schedule.css"></style>
