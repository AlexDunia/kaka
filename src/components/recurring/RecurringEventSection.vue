<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ChevronDownIcon, PencilSquareIcon, TrashIcon, XMarkIcon } from '@heroicons/vue/24/outline'
import ScheduleDatePicker from './ScheduleDatePicker.vue'
import ScheduleTimeDropdown from './ScheduleTimeDropdown.vue'
import ScheduleRepeatEditor from './ScheduleRepeatEditor.vue'
import { shouldAdvanceSchedulePicker } from '@/utils/schedulePickerNavigation'
import { useSchedulePickerOutline } from '@/composables/useSchedulePickerOutline'
import {
  cloneSchedule,
  createExplicitSchedule,
  formatScheduleDate,
  formatScheduleSession,
  calendarDate,
  scheduleOverlapError,
  isExplicitSchedule,
  sameDaySessionError,
  sessionTimeBounds,
  setSessionTime,
  completeSessions,
} from '@/utils/explicitSchedule'
import {
  addRepeatedDates,
  extendScheduleRange,
  normalizeScheduleGroups,
  repeatBatchError,
  repeatEventDates,
  scheduleGroups,
  schedulingMaximum,
  occurrenceCover,
  removeOccurrenceDate,
} from '@/utils/repeatEventDates'

const props = defineProps({ modelValue: Object, today: String, error: String })
const emit = defineEmits(['update:modelValue'])
const route = useRoute()
const schedule = ref(
  cloneSchedule(isExplicitSchedule(props.modelValue) ? props.modelValue : createExplicitSchedule()),
)
watch(
  () => props.modelValue,
  (value) => {
    if (isExplicitSchedule(value)) schedule.value = cloneSchedule(value)
  },
)
const config = computed(() => schedule.value.configurations[schedule.value.activeMode])
const hasOtherSavedDates = computed(() =>
  Object.entries(schedule.value.configurations).some(
    ([mode, saved]) =>
      mode !== schedule.value.activeMode &&
      (Object.keys(saved.days).length || Object.keys(saved.drafts).length),
  ),
)
const groups = computed(() => scheduleGroups(config.value))
const maximum = computed(() => schedulingMaximum(props.today, config.value))
const root = ref(null),
  addButton = ref(null),
  returnFocus = ref(null)
const panel = ref(groups.value.length ? '' : 'date'),
  message = ref(''),
  status = ref(''),
  openControl = ref('')
const pickerOutlineStyle = useSchedulePickerOutline(root, openControl)
const editing = ref(''),
  sourceDate = ref('')
const draft = reactive({
  date: props.today || '',
  sessions: [{ startTime: '', endTime: '' }],
  customize: false,
  name: '',
  coverImage: '',
})
const canAddTime = computed(
  () =>
    draft.sessions.length < 24 &&
    !sameDaySessionError(draft.sessions) &&
    draft.sessions.at(-1).endTime < '23:59',
)
const repeat = reactive({ frequency: 'weekly', until: '', customize: false, edits: {} })
const readingImage = ref(false)
let reader
const previewDates = computed(() =>
  repeatEventDates(sourceDate.value, repeat.frequency, repeat.until, maximum.value),
)
const readOnly = computed(() => Boolean(editing.value && editing.value < props.today))
const repeatTitle = computed(() =>
  repeat.frequency === 'weekly'
    ? `Repeat every ${formatScheduleDate(sourceDate.value, { weekday: 'long' })}`
    : `Repeat monthly on day ${Number(sourceDate.value.slice(-2))}`,
)
function update(change) {
  const next = cloneSchedule(schedule.value)
  change(next.configurations[next.activeMode])
  schedule.value = next
  emit('update:modelValue', next)
}
async function show(view) {
  if (typeof document !== 'undefined') returnFocus.value = document.activeElement
  panel.value = view
  message.value = ''
  status.value = ''
  openControl.value = ''
  await nextTick()
  root.value
    ?.querySelector(view === 'date' ? '#schedule-date-title' : '#schedule-repeat-title')
    ?.focus({ preventScroll: true })
}
function resetDraft() {
  editing.value = ''
  Object.assign(draft, {
    date: props.today,
    sessions: [{ startTime: '', endTime: '' }],
    customize: false,
    name: '',
    coverImage: '',
  })
}
function close() {
  reader?.abort()
  readingImage.value = false
  panel.value = groups.value.length ? '' : 'date'
  openControl.value = ''
  message.value = ''
  resetDraft()
  void nextTick(() => {
    if (returnFocus.value?.isConnected) returnFocus.value.focus({ preventScroll: true })
    else addButton.value?.focus({ preventScroll: true })
  })
}
function pendingDate() {
  if (panel.value !== 'date') return false
  return Boolean(
    readingImage.value ||
      editing.value ||
      draft.date !== props.today ||
      draft.name ||
      draft.coverImage ||
      draft.sessions.some((slot) => slot.startTime || slot.endTime),
  )
}
function canLeaveDate() {
  if (!pendingDate()) return true
  message.value = 'Add this date or cancel your changes before choosing another date.'
  return false
}
function pendingError() {
  if (readingImage.value) message.value = 'Wait for your cover to finish preparing before saving.'
  else if (pendingDate())
    message.value = 'Add this date or cancel your changes before saving your event.'
  else if (panel.value === 'repeat')
    message.value = 'Add your repeated dates or cancel the repeat range before saving your event.'
  else return ''
  return message.value
}
defineExpose({ pendingError })
function chooseSavedMode(mode) {
  if (!canLeaveDate()) return
  close()
  const next = cloneSchedule(schedule.value)
  next.activeMode = mode
  schedule.value = next
  emit('update:modelValue', next)
}
function openDate(date = '') {
  reader?.abort()
  readingImage.value = false
  editing.value = date
  const day = config.value.days[date]
  const parked = config.value.drafts[date]
  Object.assign(draft, {
    date: date || props.today,
    sessions: cloneSchedule(
      parked?.slots || (day?.sessions.length ? day.sessions : [{ startTime: '', endTime: '' }]),
    ),
    customize: Boolean(day?.name || occurrenceCover(config.value, date)),
    name: day?.name || '',
    coverImage: occurrenceCover(config.value, date),
  })
  void show('date')
}
function saveDate() {
  if (readingImage.value) return
  if (readOnly.value) return close()
  if (!calendarDate(draft.date) || draft.date < props.today || draft.date > maximum.value)
    return (message.value = 'Choose a date within your 12-month scheduling period.')
  if (
    draft.date !== editing.value &&
    (config.value.days[draft.date] || config.value.drafts[draft.date])
  )
    return (message.value = 'You already have this date. Edit its times in your schedule.')
  const issue = sameDaySessionError(draft.sessions)
  if (issue || !completeSessions(draft.sessions).length)
    return (message.value = issue || 'Choose a start and end time.')
  if (draft.customize && /[<>]/.test(draft.name))
    return (message.value = 'Use plain text for this event name.')
  const proposed = cloneSchedule(config.value)
  if (editing.value) delete proposed.days[editing.value]
  proposed.days[draft.date] = { sessions: draft.sessions }
  const overlap = scheduleOverlapError(proposed)
  if (overlap) return (message.value = overlap)
  update((current) => {
    const previous = current.days[editing.value]
    const unchangedCover =
      previous?.coverSource && draft.coverImage === occurrenceCover(current, editing.value)
    if (editing.value && editing.value !== draft.date) removeOccurrenceDate(current, editing.value)
    current.days[draft.date] = {
      ...previous,
      sessions: completeSessions(draft.sessions),
      inheritance: 'independent',
      ...(draft.customize && draft.name.trim() ? { name: draft.name.trim() } : {}),
      ...(draft.customize && draft.coverImage ? { coverImage: draft.coverImage } : {}),
    }
    if (!draft.customize || !draft.name.trim()) delete current.days[draft.date].name
    if (!draft.customize || !draft.coverImage) delete current.days[draft.date].coverImage
    if (unchangedCover && draft.customize && draft.coverImage && editing.value === draft.date)
      delete current.days[draft.date].coverImage
    else delete current.days[draft.date].coverSource
    if (editing.value !== draft.date) delete current.days[draft.date].repeat
    for (const day of Object.values(current.days)) {
      if (day.coverSource && !current.days[day.coverSource]?.coverImage) delete day.coverSource
    }
    delete current.drafts[draft.date]
    extendScheduleRange(current)
    normalizeScheduleGroups(current)
  })
  close()
}
function removeDate(date) {
  if (date < props.today) return
  update((current) => {
    removeOccurrenceDate(current, date)
  })
  status.value = 'Date removed from your schedule. Save your event to keep this change.'
  if (
    !groups.value.length ||
    (panel.value === 'repeat' && sourceDate.value === date) ||
    (panel.value === 'date' && editing.value === date)
  )
    close()
}
function openRepeat(date, frequency) {
  if (!canLeaveDate()) return
  sourceDate.value = date
  Object.assign(repeat, { frequency, until: '', customize: false, edits: {} })
  void show('repeat')
}
function chooseRepeat(date, frequency) {
  openControl.value = ''
  openRepeat(date, frequency)
}
function removeTime(index) {
  draft.sessions.splice(index, 1)
  openControl.value = ''
}
function addTime() {
  const issue = sameDaySessionError(draft.sessions)
  if (issue) return (message.value = issue)
  if (!canAddTime.value) return
  draft.sessions.push({ startTime: '', endTime: '' })
  openControl.value = shouldAdvanceSchedulePicker()
    ? `date-${draft.sessions.length - 1}-startTime`
    : ''
  message.value = ''
}
function slotsFor(date) {
  return repeat.customize && repeat.edits[date]
    ? repeat.edits[date]
    : config.value.days[sourceDate.value]?.sessions || []
}
function setRepeatTime(date, index, field, value) {
  const slots = repeat.edits[date] || cloneSchedule(config.value.days[sourceDate.value].sessions)
  if (!setSessionTime(slots, index, field, value))
    return (message.value = 'Choose a time within this date’s available times.')
  repeat.edits[date] = slots
  openControl.value =
    shouldAdvanceSchedulePicker() && field === 'startTime' ? `${date}-${index}-endTime` : ''
  message.value = ''
}
function saveRepeat() {
  const sessions = Object.fromEntries(previewDates.value.map((date) => [date, slotsFor(date)]))
  const issue = repeatBatchError(config.value, previewDates.value, sessions, maximum.value)
  if (issue) return (message.value = issue)
  update((current) =>
    addRepeatedDates(current, sourceDate.value, repeat.frequency, previewDates.value, sessions),
  )
  close()
}
function setTime(index, field, value) {
  if (!setSessionTime(draft.sessions, index, field, value))
    return (message.value = 'Choose a time within this date’s available times.')
  openControl.value =
    shouldAdvanceSchedulePicker() && field === 'startTime' ? `date-${index}-endTime` : ''
  message.value = ''
}
function selectDate(value) {
  draft.date = value
  openControl.value = shouldAdvanceSchedulePicker() ? 'date-0-startTime' : ''
}
function toggleControl(key) {
  openControl.value = openControl.value === key ? '' : key
}
function dismissControls(event) {
  if (!event.target.closest('.schedule-time-control, .schedule-date-field, .schedule-repeat-menu'))
    openControl.value = ''
}
function outside(event) {
  if (!root.value?.contains(event.target)) openControl.value = ''
}
function leaveMenu(event) {
  if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget))
    openControl.value = ''
}
function menuEscape(event) {
  if (!openControl.value.startsWith('menu-')) return
  event.preventDefault()
  event.stopPropagation()
  event.target.closest('details')?.querySelector('summary')?.focus()
  openControl.value = ''
}
function finish() {
  const count = Object.keys(config.value.days).length
  status.value = `Schedule ready. ${count} ${count === 1 ? 'date' : 'dates'} added. Save your event to keep these dates.`
}
function dateEnter(event) {
  if (event.target.matches('input[type="text"]')) {
    event.preventDefault()
    if (!readingImage.value) saveDate()
  }
}
function uploadCover(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  if (
    !['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(file.type) ||
    file.size > 5 * 1024 * 1024
  )
    return (message.value = 'Choose a JPEG, PNG, GIF or WebP image up to 5 MB.')
  reader?.abort()
  reader = new FileReader()
  readingImage.value = true
  reader.onload = () => {
    draft.coverImage = String(reader.result)
    readingImage.value = false
    message.value = ''
  }
  reader.onerror = () => {
    readingImage.value = false
    message.value = 'We couldn’t read that image. Choose it again.'
  }
  reader.readAsDataURL(file)
}
watch(
  () => route.fullPath,
  () => {
    openControl.value = ''
  },
)
onMounted(() => document.addEventListener('pointerdown', outside))
onBeforeUnmount(() => {
  reader?.abort()
  document.removeEventListener('pointerdown', outside)
})
</script>

<template>
  <section
    ref="root"
    class="rh-schedule"
    :class="{ 'has-moving-picker-outline': pickerOutlineStyle }"
    aria-label="Recurring event schedule"
    data-error-key="repeatSchedule"
    @pointerdown="dismissControls"
    @keydown.esc="menuEscape"
  >
    <span
      v-if="pickerOutlineStyle"
      class="schedule-picker-outline"
      :style="pickerOutlineStyle"
      aria-hidden="true"
    />
    <div
      v-if="hasOtherSavedDates"
      class="schedule-frequency schedule-list-heading"
      role="group"
      aria-label="Saved schedules"
    >
      <button
        v-for="mode in ['weekly', 'monthly']"
        :key="mode"
        type="button"
        :aria-pressed="schedule.activeMode === mode"
        @click="chooseSavedMode(mode)"
      >
        {{ mode === 'weekly' ? 'Saved weekly dates' : 'Saved monthly dates' }}
      </button>
    </div>
    <p v-if="error" class="schedule-error" role="alert">{{ error }}</p>
    <div v-if="groups.length" class="schedule-saved-list" aria-label="Event dates">
      <div
        v-for="group in groups"
        :key="group.key"
        class="schedule-saved-entry"
        :data-schedule-date="group.dates[0]"
      >
        <div class="schedule-date-group">
          <div class="schedule-date-summary">
            <div class="schedule-date-badge" aria-hidden="true">
              <small>{{ formatScheduleDate(group.dates[0], { month: 'short' }) }}</small
              ><strong>{{ Number(group.dates[0].slice(-2)) }}</strong>
            </div>
            <div class="schedule-date-info">
              <strong>{{
                config.days[group.dates[0]].name ||
                formatScheduleDate(group.dates[0], {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })
              }}</strong>
              <p v-if="config.days[group.dates[0]].name" class="schedule-muted">
                {{ formatScheduleDate(group.dates[0]) }}
              </p>
              <p
                v-for="slot in config.days[group.dates[0]].sessions"
                :key="slot.startTime"
                class="schedule-muted"
              >
                {{ formatScheduleSession(slot) }}
              </p>
              <p v-if="!config.days[group.dates[0]].sessions.length" class="schedule-muted">
                No time selected
              </p>
              <p v-if="group.frequency" class="schedule-series-label">
                {{ group.frequency === 'weekly' ? 'Weekly' : 'Monthly' }} ·
                {{ group.dates.length }} dates
              </p>
            </div>
            <div class="schedule-date-actions">
              <details
                v-if="
                  !group.frequency &&
                  group.dates[0] >= today &&
                  config.days[group.dates[0]].sessions.length
                "
                :open="openControl === `menu-${group.dates[0]}`"
                class="schedule-repeat-menu"
                @focusout="leaveMenu"
              >
                <summary
                  :aria-expanded="openControl === `menu-${group.dates[0]}`"
                  @click.prevent="toggleControl(`menu-${group.dates[0]}`)"
                >
                  Repeat<ChevronDownIcon aria-hidden="true" />
                </summary>
                <div>
                  <button
                    v-for="frequency in ['weekly', 'monthly']"
                    :key="frequency"
                    type="button"
                    @click="chooseRepeat(group.dates[0], frequency)"
                  >
                    {{ frequency === 'weekly' ? 'Weekly' : 'Monthly'
                    }}<small>{{
                      frequency === 'weekly'
                        ? `Every ${formatScheduleDate(group.dates[0], { weekday: 'long' })}`
                        : `On day ${Number(group.dates[0].slice(-2))} of each month`
                    }}</small>
                  </button>
                </div>
              </details>
              <button
                type="button"
                class="schedule-icon schedule-close"
                :aria-label="`Edit ${formatScheduleDate(group.dates[0])}`"
                @click="openDate(group.dates[0])"
              >
                <PencilSquareIcon />
              </button>
              <button
                type="button"
                class="schedule-icon schedule-close"
                :disabled="group.dates[0] < today"
                :aria-label="`Remove ${formatScheduleDate(group.dates[0])}`"
                @click="removeDate(group.dates[0])"
              >
                <TrashIcon />
              </button>
            </div>
          </div>
          <div v-if="group.frequency" class="schedule-series-children">
            <div v-for="date in group.dates.slice(1)" :key="date" class="schedule-series-child">
              <div class="schedule-child-info">
                <strong>{{
                  config.days[date].name ||
                  formatScheduleDate(date, {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })
                }}</strong>
                <p v-if="config.days[date].name" class="schedule-muted">
                  {{ formatScheduleDate(date) }}
                </p>
                <p
                  v-for="slot in config.days[date].sessions"
                  :key="slot.startTime"
                  class="schedule-muted"
                >
                  {{ formatScheduleSession(slot) }}
                </p>
              </div>
              <div class="schedule-day-actions">
                <button
                  type="button"
                  class="schedule-icon schedule-close"
                  :aria-label="`Edit ${formatScheduleDate(date)}`"
                  @click="openDate(date)"
                >
                  <PencilSquareIcon /></button
                ><button
                  type="button"
                  class="schedule-icon schedule-close"
                  :disabled="date < today"
                  :aria-label="`Remove ${formatScheduleDate(date)}`"
                  @click="removeDate(date)"
                >
                  <TrashIcon />
                </button>
              </div>
            </div>
          </div>
        </div>
        <ScheduleRepeatEditor
          v-if="panel === 'repeat' && sourceDate === group.dates[0]"
          :title="repeatTitle"
          :source-date="sourceDate"
          :frequency="repeat.frequency"
          :until="repeat.until"
          :maximum="maximum"
          :customize="repeat.customize"
          :dates="previewDates"
          :sessions-for="slotsFor"
          :open-control="openControl"
          :error="message"
          @update:until="repeat.until = $event"
          @update:customize="repeat.customize = $event"
          @toggle-control="toggleControl"
          @set-time="setRepeatTime"
          @cancel="close"
          @save="saveRepeat"
        />
      </div>
    </div>

    <section
      v-if="panel === 'date'"
      class="schedule-date-editor"
      aria-label="Event date"
      @keydown.enter="dateEnter"
    >
      <p v-if="readOnly" class="schedule-muted schedule-inline-hint">
        Past dates stay in your schedule. You can’t change them here.
      </p>
      <fieldset
        id="schedule-date-title"
        tabindex="-1"
        aria-label="Event date details"
        :disabled="readOnly || readingImage"
      >
        <div class="schedule-inline-fields">
          <ScheduleDatePicker
            :model-value="draft.date"
            label="Dates"
            :disabled="readOnly || readingImage"
            :minimum="today"
            :maximum="maximum"
            :open="openControl === 'date-calendar'"
            @toggle="toggleControl('date-calendar')"
            @update:model-value="selectDate"
          />
          <div class="schedule-sessions">
            <div v-for="(slot, index) in draft.sessions" :key="index" class="schedule-session">
              <ScheduleTimeDropdown
                v-for="field in ['startTime', 'endTime']"
                :key="field"
                :model-value="slot[field]"
                :label="field === 'startTime' ? 'Start time' : 'End time'"
                :anchor="slot.startTime"
                v-bind="sessionTimeBounds(draft.sessions, index, field)"
                :open="openControl === `date-${index}-${field}`"
                @toggle="toggleControl(`date-${index}-${field}`)"
                @update:model-value="setTime(index, field, $event)"
              />
              <button
                v-if="draft.sessions.length > 1"
                type="button"
                class="schedule-icon schedule-close"
                :aria-label="`Remove time ${index + 1}`"
                @click="removeTime(index)"
              >
                <XMarkIcon />
              </button>
            </div>
          </div>
        </div>
        <div class="schedule-occurrence-options">
          <div class="schedule-occurrence-tools">
            <label class="schedule-check"
              ><input v-model="draft.customize" type="checkbox" />Customize this occurrence</label
            >
            <button
              v-if="draft.sessions.length < 24"
              type="button"
              class="schedule-link"
              :disabled="!canAddTime"
              @click="addTime"
            >
              Add another time for the same day
            </button>
          </div>
          <section
            v-if="draft.customize"
            class="schedule-occurrence-custom"
            aria-labelledby="occurrence-custom-title"
            aria-describedby="occurrence-custom-help"
          >
            <div class="schedule-occurrence-heading">
              <h3 id="occurrence-custom-title">Details for this date</h3>
              <p id="occurrence-custom-help" class="schedule-muted">
                Set a name or cover for this date. The main event details stay the same.
              </p>
            </div>
            <div class="schedule-occurrence-field">
              <label class="schedule-label" for="occurrence-name">Name for this date</label>
              <input
                id="occurrence-name"
                v-model="draft.name"
                type="text"
                maxlength="100"
                class="schedule-name-input"
                placeholder="Use main event name"
                aria-describedby="occurrence-custom-help"
              />
            </div>
            <div class="schedule-occurrence-field">
              <label class="schedule-label" for="occurrence-cover">Cover for this date</label>
              <div class="schedule-cover-upload">
                <img
                  v-if="draft.coverImage"
                  :src="draft.coverImage"
                  alt="Cover for this event date"
                  class="schedule-cover-preview"
                /><input
                  id="occurrence-cover"
                  type="file"
                  aria-describedby="occurrence-custom-help"
                  accept="image/jpeg,image/png,image/gif,image/webp"
                  @change="uploadCover"
                /><button
                  v-if="draft.coverImage"
                  type="button"
                  class="schedule-link"
                  @click="draft.coverImage = ''"
                >
                  Remove
                </button>
              </div>
            </div>
          </section>
        </div>
      </fieldset>
      <p v-if="message" class="schedule-error" role="alert">{{ message }}</p>
      <div class="schedule-inline-actions">
        <button v-if="groups.length" type="button" class="schedule-link" @click="close">
          Cancel</button
        ><button type="button" class="schedule-primary" :disabled="readingImage" @click="saveDate">
          {{
            readingImage
              ? 'Preparing cover…'
              : readOnly
                ? 'Done'
                : editing
                  ? 'Save changes'
                  : 'Add date'
          }}
        </button>
      </div>
    </section>
    <div v-if="!panel && groups.length" class="schedule-inline-footer">
      <button ref="addButton" type="button" class="schedule-link" @click="openDate()">
        Add another date</button
      ><button type="button" class="schedule-primary" @click="finish">Done</button>
    </div>
    <p v-if="status" class="schedule-muted schedule-inline-status" role="status">{{ status }}</p>
    <p class="schedule-muted schedule-list-note">
      Your dates are saved when you save your event. Publishing recurring events isn’t available
      yet.
    </p>
  </section>
</template>
<style src="@/styles/recurring-schedule.css"></style>
