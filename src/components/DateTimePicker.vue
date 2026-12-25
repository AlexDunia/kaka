<template>
  <div class="datetime-picker">
    <div class="datetime-picker-header">
      <h3>{{ title }}</h3>
      <button
        @click="$emit('close')"
        type="button"
        class="close-btn"
        aria-label="Close date and time picker"
      >
        <XMarkIcon aria-hidden="true" />
      </button>
    </div>

    <div class="datetime-picker-body" :class="{ 'single-panel': mode !== 'datetime' }">
      <div v-if="mode !== 'time'" class="date-picker-container">
        <div class="section-label">Choose date</div>
        <div class="calendar-header">
          <button type="button" @click="prevMonth" class="nav-btn" aria-label="Previous month">
            <ChevronLeftIcon aria-hidden="true" />
          </button>
          <span>{{ monthYearDisplay }}</span>
          <button type="button" @click="nextMonth" class="nav-btn" aria-label="Next month">
            <ChevronRightIcon aria-hidden="true" />
          </button>
        </div>

        <div class="calendar-weekdays">
          <div v-for="day in weekDays" :key="day" class="weekday">{{ day }}</div>
        </div>

        <div class="calendar-days">
          <button
            v-for="day in calendarDays"
            :key="day.date"
            type="button"
            class="day-cell"
            :class="{
              empty: !day.inMonth,
              today: day.isToday,
              selected: day.isSelected,
              disabled: day.isDisabled,
            }"
            :disabled="!day.inMonth || day.isDisabled"
            :aria-pressed="day.isSelected"
            :aria-current="day.isToday ? 'date' : undefined"
            :aria-label="day.date.toLocaleDateString(undefined, { dateStyle: 'full' })"
            @click="selectDate(day.date)"
          >
            <span v-if="day.inMonth">{{ day.day }}</span>
          </button>
        </div>
      </div>

      <div v-if="mode !== 'date'" class="time-picker-container">
        <div class="section-label">Choose time</div>
        <div class="time-inputs">
          <div class="time-input-group">
            <label>Hour</label>
            <div class="time-buttons">
              <button
                type="button"
                @click="incrementHours"
                class="time-btn"
                aria-label="Increase hours"
              >
                <PlusIcon aria-hidden="true" />
              </button>
              <span>{{ formattedHours }}</span>
              <button
                type="button"
                @click="decrementHours"
                class="time-btn"
                aria-label="Decrease hours"
              >
                <MinusIcon aria-hidden="true" />
              </button>
            </div>
          </div>

          <div class="time-separator">:</div>

          <div class="time-input-group">
            <label>Minute</label>
            <div class="time-buttons">
              <button
                type="button"
                @click="incrementMinutes"
                class="time-btn"
                aria-label="Increase minutes"
              >
                <PlusIcon aria-hidden="true" />
              </button>
              <span>{{ formattedMinutes }}</span>
              <button
                type="button"
                @click="decrementMinutes"
                class="time-btn"
                aria-label="Decrease minutes"
              >
                <MinusIcon aria-hidden="true" />
              </button>
            </div>
          </div>

          <div v-if="use12HourFormat" class="time-input-group period-group">
            <label>Period</label>
            <div class="ampm-toggle">
              <button
                type="button"
                @click="setPeriod('AM')"
                :class="{ active: period === 'AM' }"
                :aria-pressed="period === 'AM'"
              >
                AM
              </button>
              <button
                type="button"
                @click="setPeriod('PM')"
                :class="{ active: period === 'PM' }"
                :aria-pressed="period === 'PM'"
              >
                PM
              </button>
            </div>
          </div>
        </div>
        <p class="datetime-summary">{{ selectedSummary }}</p>
        <p v-if="timeConstraintMessage" class="time-constraint-message" role="alert">
          {{ timeConstraintMessage }}
        </p>
      </div>
    </div>

    <div class="datetime-picker-actions">
      <button type="button" @click="$emit('close')" class="cancel-btn">Cancel</button>
      <button type="button" @click="applySelection" class="apply-btn" :disabled="!selectionValid">
        {{ applyButtonLabel }}
      </button>
    </div>
  </div>
</template>

<script setup>
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  MinusIcon,
  PlusIcon,
  XMarkIcon,
} from '@heroicons/vue/24/outline'
import {
  fromLocalDateTimeString,
  toLocalDateTimeString,
  isAfter,
  isAfterOrEqual,
} from '@/utils/eventDateTime'
import { ref, computed, onMounted, watch } from 'vue'

const props = defineProps({
  title: {
    type: String,
    default: 'Select date and time',
  },
  initialDateTime: {
    type: Date,
    default: () => new Date(),
  },
  minDate: {
    type: Date,
    default: null,
  },
  minDateTime: {
    type: Date,
    default: null,
  },
  maxDate: {
    type: Date,
    default: null,
  },
  maxDateTime: {
    type: Date,
    default: null,
  },
  use12HourFormat: {
    type: Boolean,
    default: true,
  },
  mode: {
    type: String,
    default: 'datetime',
    validator: (value) => ['datetime', 'date', 'time'].includes(value),
  },
  invalidTimeMessage: {
    type: String,
    default: 'Choose a later time.',
  },
})

const emit = defineEmits(['update:dateTime', 'close'])

const currentMonth = ref(new Date().getMonth())
const currentYear = ref(new Date().getFullYear())
const selectedDate = ref(fromLocalDateTimeString(toLocalDateTimeString(props.initialDateTime)))
const hours = ref(Number(toLocalDateTimeString(props.initialDateTime).slice(11, 13)))
const minutes = ref(Number(toLocalDateTimeString(props.initialDateTime).slice(14, 16)))
const period = ref(hours.value >= 12 ? 'PM' : 'AM')

// Computed Properties
const weekDays = computed(() => ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'])

const monthYearDisplay = computed(() => {
  const options = { month: 'long', year: 'numeric' }
  return new Date(currentYear.value, currentMonth.value).toLocaleDateString(undefined, options)
})

const calendarDays = computed(() => {
  const days = []
  const firstDayOfMonth = new Date(currentYear.value, currentMonth.value, 1).getDay()
  const daysInMonth = new Date(currentYear.value, currentMonth.value + 1, 0).getDate()
  const today = new Date()
  today.setHours(0, 0, 0, 0)

  // Previous month days
  const prevMonthDays = new Date(currentYear.value, currentMonth.value, 0).getDate()
  for (let i = firstDayOfMonth - 1; i >= 0; i--) {
    const date = new Date(currentYear.value, currentMonth.value - 1, prevMonthDays - i)
    days.push({
      day: prevMonthDays - i,
      date,
      inMonth: false,
      isToday: false,
      isSelected: isSameDay(date, selectedDate.value),
      isDisabled: isDateDisabled(date),
    })
  }

  // Current month days
  for (let i = 1; i <= daysInMonth; i++) {
    const date = new Date(currentYear.value, currentMonth.value, i)
    days.push({
      day: i,
      date,
      inMonth: true,
      isToday: isSameDay(date, today),
      isSelected: isSameDay(date, selectedDate.value),
      isDisabled: isDateDisabled(date),
    })
  }

  // Next month days
  const daysNeeded = 42 - days.length
  for (let i = 1; i <= daysNeeded; i++) {
    const date = new Date(currentYear.value, currentMonth.value + 1, i)
    days.push({
      day: i,
      date,
      inMonth: false,
      isToday: false,
      isSelected: isSameDay(date, selectedDate.value),
      isDisabled: isDateDisabled(date),
    })
  }

  return days
})

const formattedHours = computed(() => {
  if (props.use12HourFormat) {
    let h = hours.value % 12
    return h === 0 ? 12 : h < 10 ? '0' + h : h
  }
  return hours.value < 10 ? '0' + hours.value : hours.value
})

const formattedMinutes = computed(() => {
  return minutes.value < 10 ? '0' + minutes.value : minutes.value
})

const selectedSummary = computed(() =>
  new Date(`${toLocalDateTimeString(selectedDate.value)}Z`).toLocaleString(
    undefined,
    props.mode === 'date'
      ? {
          timeZone: 'UTC',
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }
      : props.mode === 'time'
        ? {
            timeZone: 'UTC',
            hour: '2-digit',
            minute: '2-digit',
          }
        : {
            timeZone: 'UTC',
            weekday: 'short',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          },
  ),
)

const applyButtonLabel = computed(() => {
  if (props.mode === 'date') return 'Set date'
  if (props.mode === 'time') return 'Set time'
  return 'Set date and time'
})
const selectionValid = computed(() => {
  const value = selectedDate.value?.getTime()
  if (!Number.isFinite(value)) return false
  if (props.minDateTime && !isAfterOrEqual(selectedDate.value, props.minDateTime)) return false
  if (props.maxDateTime && isAfter(selectedDate.value, props.maxDateTime)) return false
  return true
})

const timeConstraintMessage = computed(() => {
  if (selectionValid.value) return ''
  if (props.maxDateTime && isAfter(selectedDate.value, props.maxDateTime)) {
    return 'Choose a time no later than the allowed maximum.'
  }
  return props.invalidTimeMessage
})

// Methods
function isSameDay(date1, date2) {
  return (
    date1.getDate() === date2.getDate() &&
    date1.getMonth() === date2.getMonth() &&
    date1.getFullYear() === date2.getFullYear()
  )
}

function isDateDisabled(date) {
  const target = new Date(date)
  target.setHours(0, 0, 0, 0)
  if (props.minDate) {
    const min = new Date(props.minDate)
    min.setHours(0, 0, 0, 0)
    if (target < min) return true
  }
  if (props.maxDate) {
    const max = new Date(props.maxDate)
    max.setHours(23, 59, 59, 999)
    if (target > max) return true
  }
  return false
}

function prevMonth() {
  if (currentMonth.value === 0) {
    currentMonth.value = 11
    currentYear.value--
  } else {
    currentMonth.value--
  }
}

function nextMonth() {
  if (currentMonth.value === 11) {
    currentMonth.value = 0
    currentYear.value++
  } else {
    currentMonth.value++
  }
}

function selectDate(date) {
  const newDate = new Date(date)
  selectedDate.value = newDate
  updateSelectedDateTime()
}

function incrementHours() {
  if (props.use12HourFormat) {
    if (hours.value === 11) {
      hours.value = 12
      period.value = period.value === 'AM' ? 'PM' : 'AM'
    } else if (hours.value === 12) {
      hours.value = 1
    } else {
      hours.value += 1
    }
  } else {
    hours.value = (hours.value + 1) % 24
  }
  updateSelectedDateTime()
}

function decrementHours() {
  if (props.use12HourFormat) {
    if (hours.value === 12) {
      hours.value = 11
      period.value = period.value === 'AM' ? 'PM' : 'AM'
    } else if (hours.value === 1) {
      hours.value = 12
    } else {
      hours.value -= 1
    }
  } else {
    hours.value = (hours.value - 1 + 24) % 24
  }
  updateSelectedDateTime()
}

function incrementMinutes() {
  minutes.value = (minutes.value + 5) % 60
  updateSelectedDateTime()
}

function decrementMinutes() {
  minutes.value = (minutes.value - 5 + 60) % 60
  updateSelectedDateTime()
}

function setPeriod(newPeriod) {
  if (period.value !== newPeriod) {
    period.value = newPeriod
    if (newPeriod === 'AM' && hours.value >= 12) {
      hours.value -= 12
    } else if (newPeriod === 'PM' && hours.value < 12) {
      hours.value += 12
    }
    updateSelectedDateTime()
  }
}

function updateSelectedDateTime() {
  let h = hours.value
  if (props.use12HourFormat && period.value === 'PM' && h < 12) {
    h += 12
  } else if (props.use12HourFormat && period.value === 'AM' && h === 12) {
    h = 0
  }
  const date = toLocalDateTimeString(selectedDate.value).slice(0, 10)
  const pad = (part) => String(part).padStart(2, '0')
  selectedDate.value = fromLocalDateTimeString(`${date}T${pad(h)}:${pad(minutes.value)}:00`)
}

function applySelection() {
  if (!selectionValid.value) return
  emit('update:dateTime', selectedDate.value)
  emit('close')
}

// Initialize
onMounted(() => {
  if (props.initialDateTime) {
    currentMonth.value = props.initialDateTime.getMonth()
    currentYear.value = props.initialDateTime.getFullYear()
    selectedDate.value = fromLocalDateTimeString(toLocalDateTimeString(props.initialDateTime))
    hours.value = Number(toLocalDateTimeString(props.initialDateTime).slice(11, 13))
    minutes.value = Number(toLocalDateTimeString(props.initialDateTime).slice(14, 16))
    period.value = hours.value >= 12 ? 'PM' : 'AM'

    if (props.use12HourFormat && hours.value > 12) {
      hours.value = hours.value % 12
    }
    if (props.use12HourFormat && hours.value === 0) {
      hours.value = 12
    }
  }
})

// Watch for prop changes
watch(
  () => props.initialDateTime,
  (newValue) => {
    if (newValue) {
      currentMonth.value = newValue.getMonth()
      currentYear.value = newValue.getFullYear()
      selectedDate.value = fromLocalDateTimeString(toLocalDateTimeString(newValue))
      hours.value = Number(toLocalDateTimeString(newValue).slice(11, 13))
      minutes.value = Number(toLocalDateTimeString(newValue).slice(14, 16))
      period.value = hours.value >= 12 ? 'PM' : 'AM'

      if (props.use12HourFormat && hours.value > 12) {
        hours.value = hours.value % 12
      }
      if (props.use12HourFormat && hours.value === 0) {
        hours.value = 12
      }
    }
  },
)
</script>

<style scoped>
.datetime-picker {
  width: min(720px, calc(100vw - 32px));
  max-height: calc(100dvh - 32px);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--ds-color-border);
  border-radius: var(--ds-radius-overlay);
  background: var(--ds-color-surface);
  color: var(--ds-color-text);
  box-shadow: var(--shadow-subtle);
}

.datetime-picker button {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
  font: inherit;
  letter-spacing: normal;
  text-transform: none;
  cursor: pointer;
  transition:
    background-color var(--ds-motion-fast),
    border-color var(--ds-motion-fast);
}

.datetime-picker button:focus-visible {
  outline: 2px solid var(--ds-color-brand);
  outline-offset: 3px;
}

.datetime-picker button:disabled {
  cursor: not-allowed;
}

.datetime-picker-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--ds-space-16);
  padding: var(--ds-space-16) var(--ds-space-24);
  border-bottom: 1px solid var(--ds-color-border);
}

.datetime-picker-header h3 {
  margin: 0;
  font-size: var(--ds-size-h3);
  font-weight: var(--ds-weight-semibold);
}

.datetime-picker-body {
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) minmax(220px, 1fr);
  gap: var(--ds-space-24);
  padding: var(--ds-space-24);
  overflow-y: auto;
  min-height: 0;
}

.datetime-picker-body.single-panel {
  grid-template-columns: minmax(0, 1fr);
}

.date-picker-container,
.time-picker-container {
  min-width: 0;
}

.time-picker-container {
  padding-left: var(--ds-space-24);
  border-left: 1px solid var(--ds-color-border);
}

.single-panel .time-picker-container {
  padding-left: 0;
  border-left: 0;
}

.section-label {
  margin-bottom: var(--ds-space-16);
  color: var(--ds-color-text-secondary);
  font-size: var(--ds-size-label);
  font-weight: var(--ds-weight-semibold);
}

.calendar-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--ds-space-8);
  margin-bottom: var(--ds-space-16);
}

.calendar-header span {
  font-size: var(--ds-size-body);
  font-weight: var(--ds-weight-semibold);
}

.datetime-picker :is(.close-btn, .nav-btn, .time-btn) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 36px;
  width: 36px;
  height: 36px;
  min-width: 36px;
  min-height: 36px;
  max-width: 36px;
  max-height: 36px;
  aspect-ratio: 1;
  border: 1px solid var(--ds-color-border);
  border-radius: var(--ds-radius-pill);
  background: var(--ds-color-surface);
  color: var(--ds-color-brand);
}

.datetime-picker .close-btn {
  border-color: transparent;
  color: var(--ds-color-text-secondary);
}

.datetime-picker :is(.close-btn, .nav-btn, .time-btn):hover {
  background: var(--ds-color-surface-subtle);
}

.datetime-picker :is(.close-btn, .nav-btn, .time-btn) svg {
  width: 18px;
  height: 18px;
  flex: none;
}

.calendar-weekdays,
.calendar-days {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: var(--ds-space-4);
  justify-items: center;
}

.calendar-weekdays {
  margin-bottom: var(--ds-space-8);
}

.weekday {
  padding-block: var(--ds-space-4);
  color: var(--ds-color-text-muted);
  font-size: var(--ds-size-small);
}

.datetime-picker .day-cell {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  align-self: center;
  width: min(36px, 100%);
  height: auto;
  min-height: 0;
  aspect-ratio: 1;
  border: 1px solid transparent;
  border-radius: var(--ds-radius-pill);
  background: transparent;
  color: var(--ds-color-text);
  font-size: var(--ds-size-body);
}

.day-cell:not(:disabled):not(.selected):hover {
  background: var(--ds-color-brand-soft);
  color: var(--ds-color-brand);
}

.datetime-picker .day-cell.today:not(.selected) {
  border-color: var(--ds-color-selection-border);
  color: var(--ds-color-brand);
  font-weight: var(--ds-weight-semibold);
}

.datetime-picker .day-cell.selected {
  background: var(--ds-color-brand);
  color: var(--ds-color-on-brand);
  font-weight: var(--ds-weight-semibold);
}

.datetime-picker .day-cell.disabled {
  color: var(--ds-color-text-muted);
  opacity: 0.4;
}

.time-inputs {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: var(--ds-space-16) var(--ds-space-8);
}

.time-input-group,
.time-buttons {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--ds-space-8);
}

.time-input-group label {
  color: var(--ds-color-text-secondary);
  font-size: var(--ds-size-small);
}

.time-buttons span {
  min-width: 44px;
  text-align: center;
  font-size: 28px;
  line-height: 1.4;
  font-weight: var(--ds-weight-semibold);
  font-variant-numeric: tabular-nums;
}

.time-separator {
  padding-top: 22px;
  font-size: 24px;
  color: var(--ds-color-text-muted);
}

.period-group {
  grid-column: 1 / -1;
}

.ampm-toggle {
  display: flex;
  gap: var(--ds-space-4);
  padding: var(--ds-space-4);
  border: 1px solid var(--ds-color-border);
  border-radius: var(--ds-radius-control);
  background: var(--ds-color-surface-subtle);
}

.ampm-toggle button {
  min-width: 64px;
  min-height: 36px;
  border: 1px solid transparent;
  border-radius: var(--ds-radius-control);
  background: transparent;
  color: var(--ds-color-text-secondary);
  font-size: var(--ds-size-body);
}

.ampm-toggle button.active {
  border-color: var(--ds-color-selection-border);
  background: var(--ds-color-surface);
  color: var(--ds-color-brand);
  font-weight: var(--ds-weight-semibold);
}

.datetime-summary {
  margin: var(--ds-space-20) 0 0;
  padding: var(--ds-space-12);
  border-radius: var(--ds-radius-control);
  background: var(--ds-color-surface-subtle);
  color: var(--ds-color-text-secondary);
  font-size: var(--ds-size-small);
  line-height: 1.5;
  text-align: center;
}

.time-constraint-message {
  margin: var(--ds-space-12) 0 0;
  color: var(--ds-color-danger);
  font-size: var(--ds-size-small);
  line-height: 1.5;
}

.datetime-picker-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--ds-space-8);
  padding: var(--ds-space-16) var(--ds-space-24);
  border-top: 1px solid var(--ds-color-border);
}

.datetime-picker :is(.cancel-btn, .apply-btn) {
  min-height: 40px;
  padding: var(--ds-space-8) var(--ds-space-16);
  border: 1px solid var(--ds-color-border);
  border-radius: var(--ds-radius-control);
  font-size: var(--ds-size-body);
  font-weight: var(--ds-weight-medium);
}

.cancel-btn {
  background: var(--ds-color-surface);
  color: var(--ds-color-text);
}

.cancel-btn:hover {
  background: var(--ds-color-surface-subtle);
}

.datetime-picker .apply-btn {
  border-color: var(--ds-color-action);
  background: var(--ds-color-action);
  color: var(--ds-color-on-action);
}

.apply-btn:not(:disabled):hover {
  background: var(--ds-color-action-hover);
}

.apply-btn:disabled {
  opacity: 0.45;
}

@media (max-width: 600px) {
  .datetime-picker-body {
    grid-template-columns: minmax(0, 1fr);
    gap: var(--ds-space-20);
    padding: var(--ds-space-16);
  }

  .time-picker-container {
    padding: var(--ds-space-16) 0 0;
    border-left: 0;
    border-top: 1px solid var(--ds-color-border);
  }

  .time-inputs {
    grid-template-columns: 1fr auto 1fr 1fr;
    gap: var(--ds-space-8);
  }

  .period-group {
    grid-column: auto;
  }

  .ampm-toggle {
    flex-direction: column;
  }

  .ampm-toggle button {
    min-width: 48px;
  }

  .datetime-picker-header,
  .datetime-picker-actions {
    padding: var(--ds-space-16);
  }

  .datetime-picker-actions .apply-btn {
    flex: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .datetime-picker button {
    transition: none;
  }
}
</style>
