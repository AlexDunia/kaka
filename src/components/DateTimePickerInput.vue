<template>
  <div class="datetime-picker-input">
    <label v-if="label" :for="id" class="input-label">{{ label }}</label>
    <div class="input-wrapper" :class="{ 'has-error': error }">
      <input
        :id="id"
        type="text"
        readonly
        :placeholder="placeholder"
        :value="formattedValue"
        @click="openPicker"
        @keydown.enter.prevent="openPicker"
        @keydown.space.prevent="openPicker"
        aria-haspopup="dialog"
        :aria-expanded="isPickerOpen"
        :aria-invalid="Boolean(error)"
        class="datetime-input"
        :class="{ 'is-placeholder': !modelValue }"
      />
      <button
        type="button"
        @click="openPicker"
        class="calendar-icon-btn"
        aria-label="Choose date and time"
      >
        <CalendarDaysIcon aria-hidden="true" />
      </button>
    </div>
    <p v-if="error" class="error-message">{{ error }}</p>

    <Teleport to="body">
      <Transition name="rh-popup" appear
        ><div
          data-popup-overlay
          v-if="isPickerOpen"
          class="datetime-picker-modal-overlay"
          @click.capture="createEventClickFeedback"
          @click.self="closePicker"
        >
          <div
            ref="pickerPanel"
            data-popup-panel
            class="datetime-picker-modal"
            role="dialog"
            aria-modal="true"
            :aria-label="modalTitle"
            @keydown="handlePickerKeydown"
          >
            <DateTimePicker
              :title="modalTitle"
              :initial-date-time="modelValue || new Date()"
              :min-date="minDate"
              :min-date-time="minDateTime"
              :max-date="maxDate"
              :max-date-time="maxDateTime"
              :use12-hour-format="use12HourFormat"
              :invalid-time-message="invalidTimeMessage"
              @update:date-time="updateDateTime"
              @close="closePicker"
            />
          </div></div
      ></Transition>
    </Teleport>
  </div>
</template>

<script setup>
import { CalendarDaysIcon } from '@heroicons/vue/24/outline'
import { toLocalDateTimeString } from '@/utils/eventDateTime'
import { ref, computed, inject, nextTick } from 'vue'
import { v4 as uuidv4 } from 'uuid'
import DateTimePicker from './DateTimePicker.vue'

const createEventClickFeedback = inject('createEventClickFeedback', () => {})

const props = defineProps({
  modelValue: {
    type: Date,
    default: null,
  },
  label: {
    type: String,
    default: '',
  },
  placeholder: {
    type: String,
    default: 'Select date and time',
  },
  error: {
    type: String,
    default: '',
  },
  modalTitle: {
    type: String,
    default: 'Select date and time',
  },
  dateFormat: {
    type: String,
    default: 'MM/DD/YYYY',
  },
  timeFormat: {
    type: String,
    default: 'hh:mm A',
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
  invalidTimeMessage: {
    type: String,
    default: 'Choose a later time.',
  },
})

const emit = defineEmits(['update:modelValue'])

const isPickerOpen = ref(false)
const pickerPanel = ref(null)
let pickerTrigger = null
const id = ref(`datetime-picker-${uuidv4()}`)

const formattedValue = computed(() => {
  if (!props.modelValue) return ''

  // Format date according to specified format
  try {
    const date = new Date(`${toLocalDateTimeString(props.modelValue)}Z`)

    // Replace format tokens with actual values
    let formattedDate = props.dateFormat
      .replace('YYYY', date.getUTCFullYear())
      .replace('MM', String(date.getUTCMonth() + 1).padStart(2, '0'))
      .replace('DD', String(date.getUTCDate()).padStart(2, '0'))

    // Time formatting
    let hours = date.getUTCHours()
    const minutes = String(date.getUTCMinutes()).padStart(2, '0')
    let period = ''

    if (props.use12HourFormat) {
      period = hours >= 12 ? 'PM' : 'AM'
      hours = hours % 12
      hours = hours === 0 ? 12 : hours
    }

    const formattedHours = String(hours).padStart(2, '0')

    let formattedTime = props.timeFormat
      .replace('hh', formattedHours)
      .replace('HH', String(date.getUTCHours()).padStart(2, '0'))
      .replace('mm', minutes)
      .replace('A', period)

    return `${formattedDate} ${formattedTime}`
  } catch (e) {
    console.error('Error formatting date:', e)
    return ''
  }
})

async function openPicker() {
  pickerTrigger = document.activeElement
  isPickerOpen.value = true
  await nextTick()
  const initialFocus =
    pickerPanel.value?.querySelector('.day-cell.selected:not(:disabled)') ||
    pickerPanel.value?.querySelector('button:not(:disabled)')
  initialFocus?.focus({ preventScroll: true })
}

function closePicker() {
  isPickerOpen.value = false
  pickerTrigger?.focus({ preventScroll: true })
}

function handlePickerKeydown(event) {
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    closePicker()
    return
  }
  if (event.key !== 'Tab') return
  const buttons = pickerPanel.value?.querySelectorAll('button:not(:disabled)')
  if (!buttons?.length) return
  const first = buttons[0]
  const last = buttons[buttons.length - 1]
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first.focus()
  }
}

function updateDateTime(dateTime) {
  emit('update:modelValue', dateTime)
  closePicker()
}
</script>

<style scoped>
.datetime-picker-input {
  display: flex;
  flex-direction: column;
  width: 100%;
  margin-bottom: 15px;
}

.input-label {
  margin-bottom: 6px;
  font-size: 14px;
  font-weight: 500;
  color: var(--color-text);
}

.input-wrapper {
  position: relative;
  display: flex;
  width: 100%;
}

.datetime-input {
  flex: 1;
  height: 40px;
  padding: 0 40px 0 12px;
  border: 1px solid var(--color-border, color-mix(in srgb, #ddd 55%, transparent));
  border-radius: 6px;
  font-size: 14px;
  cursor: pointer;
  background-color: var(--color-surface, var(--color-surface));
  color: var(--color-text, #333);
}

.datetime-input:focus {
  outline: none;
  border-color: var(--color-accent, color-mix(in srgb, #ec4899 55%, transparent));
  box-shadow: var(--focus-ring);
}

.is-placeholder {
  color: var(--color-muted, #999);
}

.calendar-icon-btn {
  position: absolute;
  right: 10px;
  top: 50%;
  transform: translateY(-50%);
  border: none;
  background: none;
  color: var(--color-muted, #666);
  cursor: pointer;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}

.calendar-icon-btn:hover {
  color: var(--color-accent, #ec4899);
}

.input-wrapper.has-error .datetime-input {
  border-color: color-mix(in srgb, #ff4d4f 55%, transparent);
}

.error-message {
  margin-top: 5px;
  font-size: 12px;
  color: #ff4d4f;
}

.datetime-picker-modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background-color: rgba(0, 0, 0, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.datetime-picker-modal {
  max-width: calc(100vw - 32px);
}
</style>

<style scoped>
.calendar-icon-btn svg {
  color: var(--ds-color-brand);
}
</style>
