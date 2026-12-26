<script setup>
import { computed, nextTick, ref, useId, watch } from 'vue'
import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon } from '@heroicons/vue/24/outline'
import ScheduleCalendar from './ScheduleCalendar.vue'
import { calendarDate, dateKey, formatScheduleDate } from '@/utils/explicitSchedule'
import { focusScheduleOption } from '@/utils/focusScheduleOption'

const props = defineProps({
  modelValue: String,
  label: String,
  minimum: String,
  maximum: String,
  disabled: Boolean,
  open: Boolean,
  placeholder: { type: String, default: 'Choose date' },
})
const emit = defineEmits(['update:modelValue', 'toggle'])
const id = useId(),
  trigger = ref(null),
  dropdown = ref(null),
  month = ref('')
const minimumMonth = computed(() => props.minimum?.slice(0, 7))
const maximumMonth = computed(() => props.maximum?.slice(0, 7))
watch(
  () => props.open,
  async (open) => {
    if (!open) return
    let date = props.modelValue || props.minimum || dateKey(new Date())
    if (props.minimum && date < props.minimum) date = props.minimum
    if (props.maximum && date > props.maximum) date = props.maximum
    month.value = date.slice(0, 7)
    await nextTick()
    const selected =
      dropdown.value?.querySelector('.is-active:not(:disabled)') ||
      dropdown.value?.querySelector('.schedule-grid button:not(:disabled)')
    focusScheduleOption(selected, dropdown.value)
  },
  { immediate: true },
)
function navigate(offset) {
  const date = calendarDate(`${month.value}-01`)
  if (!date) return
  date.setMonth(date.getMonth() + offset)
  const next = dateKey(date).slice(0, 7)
  if (
    (minimumMonth.value && next < minimumMonth.value) ||
    (maximumMonth.value && next > maximumMonth.value)
  )
    return
  month.value = next
}
function close() {
  if (props.open) emit('toggle')
  trigger.value?.focus({ preventScroll: true })
}
function select(date) {
  if (
    props.disabled ||
    !calendarDate(date) ||
    (props.minimum && date < props.minimum) ||
    (props.maximum && date > props.maximum)
  )
    return
  close()
  emit('update:modelValue', date)
}
function leave(event) {
  if (props.open && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget))
    emit('toggle')
}
</script>
<template>
  <div class="schedule-date-field" @focusout="leave" @keydown.esc.stop.prevent="close">
    <span :id="`${id}-label`" class="schedule-label">{{ label }}</span>
    <button
      ref="trigger"
      type="button"
      class="schedule-date-button"
      :aria-labelledby="`${id}-label ${id}-value`"
      :aria-expanded="open"
      :aria-controls="`${id}-calendar`"
      :disabled="disabled"
      @click="emit('toggle')"
      @keydown.down.prevent="!open && emit('toggle')"
    >
      <span :id="`${id}-value`">{{
        modelValue ? formatScheduleDate(modelValue) : placeholder
      }}</span
      ><ChevronDownIcon aria-hidden="true" />
    </button>
    <Transition name="rh-popup" appear
      ><div
        v-if="open"
        :id="`${id}-calendar`"
        ref="dropdown"
        class="schedule-date-dropdown"
        role="group"
        :aria-label="`${label} calendar`"
      >
        <div class="schedule-month-nav">
          <button
            type="button"
            class="schedule-icon"
            aria-label="Previous month"
            :disabled="Boolean(minimumMonth && month <= minimumMonth)"
            @click="navigate(-1)"
          >
            <ChevronLeftIcon />
          </button>
          <strong>{{
            formatScheduleDate(`${month}-01`, { month: 'long', year: 'numeric' })
          }}</strong>
          <button
            type="button"
            class="schedule-icon"
            aria-label="Next month"
            :disabled="Boolean(maximumMonth && month >= maximumMonth)"
            @click="navigate(1)"
          >
            <ChevronRightIcon />
          </button>
        </div>
        <ScheduleCalendar
          :month="month"
          :minimum="minimum"
          :maximum="maximum"
          :active="modelValue"
          @select="select"
        /></div
    ></Transition>
  </div>
</template>
