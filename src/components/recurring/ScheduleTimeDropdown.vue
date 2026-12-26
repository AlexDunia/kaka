<script setup>
import { computed, nextTick, ref, useId, watch } from 'vue'

import { formatSessionTime } from '@/utils/explicitSchedule'
import { focusScheduleOption } from '@/utils/focusScheduleOption'
import { ChevronDownIcon } from '@heroicons/vue/24/outline'
const props = defineProps({
  modelValue: String,
  label: String,
  open: Boolean,
  anchor: String,
  minimum: String,
  maximum: String,
  after: String,
  disabled: Boolean,
})
const emit = defineEmits(['update:modelValue', 'toggle'])
const labelId = useId()
const list = ref(null),
  trigger = ref(null)
const validTime = (value) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value || '')
const clockTime = (minutes) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
const allowed = (value) =>
  validTime(value) &&
  !props.disabled &&
  (!props.minimum || value >= props.minimum) &&
  (!props.maximum || value <= props.maximum) &&
  (!props.after || value > props.after)
const options = computed(() => {
  const regular = Array.from({ length: 96 }, (_, index) => clockTime(index * 15))
  const extra = [props.modelValue]
  // Preserve saved minute values and narrow valid windows without a 1,440-item list.
  if (!regular.some(allowed)) {
    extra.push(props.minimum, props.maximum)
    if (validTime(props.after)) {
      const [hours, minutes] = props.after.split(':').map(Number)
      if (hours * 60 + minutes < 1439) extra.push(clockTime(hours * 60 + minutes + 1))
    }
  }
  return [...new Set([...regular, ...extra.filter(validTime)])].sort()
})
async function focusOption() {
  await nextTick()
  const anchor = props.modelValue || props.anchor || '09:00'
  let index = options.value.findIndex((value) => value >= anchor && allowed(value))
  if (index < 0) index = options.value.findIndex(allowed)
  const option = list.value?.children[index]
  if (option) {
    list.value.scrollTop = option.offsetTop - list.value.offsetTop
    focusScheduleOption(option, list.value.closest('.schedule-time-picker'))
  }
}
watch(
  () => props.open,
  (open) => {
    if (open) {
      void focusOption()
    }
  },
  { immediate: true },
)
async function select(value) {
  if (!allowed(value)) return
  emit('update:modelValue', value)
  await nextTick()
  const nextControl = trigger.value
    ?.closest('.rh-schedule')
    ?.querySelector(
      '.schedule-date-button[aria-expanded="true"], .schedule-time-field[aria-expanded="true"]',
    )
  if (!props.open && !nextControl) trigger.value?.focus({ preventScroll: true })
}
function leave(event) {
  if (props.open && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget))
    emit('toggle')
}
function keys(event, index) {
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    emit('toggle')
    trigger.value?.focus()
    return
  }
  const next =
    event.key === 'ArrowDown'
      ? index + 1
      : event.key === 'ArrowUp'
        ? index - 1
        : event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? options.value.length - 1
            : null
  if (next !== null) {
    event.preventDefault()
    const direction = event.key === 'ArrowUp' || event.key === 'End' ? -1 : 1
    let target = next
    while (target >= 0 && target < options.value.length && !allowed(options.value[target]))
      target += direction
    list.value?.children[target]?.focus()
  }
}
</script>
<template>
  <div class="schedule-time-control" @focusout="leave">
    <span :id="labelId" class="schedule-label">{{ label }}</span>
    <button
      ref="trigger"
      type="button"
      class="schedule-time-field"
      :aria-labelledby="`${labelId} ${labelId}-value`"
      :aria-expanded="open"
      :disabled="disabled"
      @click="emit('toggle')"
    >
      <strong :id="`${labelId}-value`">{{ formatSessionTime(modelValue) }}</strong>
      <ChevronDownIcon aria-hidden="true" />
    </button>
    <Transition name="rh-popup" appear
      ><div v-if="open" class="schedule-time-picker">
        <div ref="list" class="schedule-time-options" role="group" :aria-label="label">
          <button
            v-for="(value, index) in options"
            :key="value"
            type="button"
            :aria-pressed="value === modelValue"
            :disabled="!allowed(value)"
            :tabindex="value === modelValue ? 0 : -1"
            @click="select(value)"
            @keydown="keys($event, index)"
          >
            {{ formatSessionTime(value) }}
          </button>
        </div>
      </div></Transition
    >
  </div>
</template>
