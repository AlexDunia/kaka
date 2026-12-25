<script setup>
import { computed, nextTick, ref, useId, watch } from 'vue'

import { formatSessionTime } from '@/utils/explicitSchedule'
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
const precise = ref(false),
  list = ref(null),
  trigger = ref(null)
const options = computed(() =>
  Array.from({ length: precise.value ? 1440 : 96 }, (_, index) => {
    const minutes = index * (precise.value ? 1 : 15)
    return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
  }),
)
const allowed = (value) =>
  !props.disabled &&
  (!props.minimum || value >= props.minimum) &&
  (!props.maximum || value <= props.maximum) &&
  (!props.after || value > props.after)
async function focusOption() {
  await nextTick()
  const anchor = props.modelValue || props.anchor || '09:00'
  let index = options.value.findIndex((value) => value >= anchor && allowed(value))
  if (index < 0) index = options.value.findIndex(allowed)
  const option = list.value?.children[index]
  if (option) {
    list.value.scrollTop = option.offsetTop - list.value.offsetTop
    option.focus({ preventScroll: true })
  }
}
function togglePrecision() {
  precise.value = !precise.value
  focusOption()
}
watch(
  () => props.open,
  (open) => {
    if (open) {
      precise.value = Boolean(props.modelValue && Number(props.modelValue.slice(3)) % 15)
      if (!options.value.some(allowed)) precise.value = true
      void focusOption()
    }
  },
  { immediate: true },
)
async function select(value) {
  if (!allowed(value)) return
  emit('update:modelValue', value)
  await nextTick()
  if (!document.activeElement?.closest('.schedule-time-options')) trigger.value?.focus()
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
        <button type="button" class="schedule-link" @click="togglePrecision">
          {{ precise ? 'Show fewer times' : 'Show every minute' }}
        </button>
      </div></Transition
    >
  </div>
</template>
