<script setup>
import ScheduleDatePicker from './ScheduleDatePicker.vue'
import ScheduleTimeDropdown from './ScheduleTimeDropdown.vue'
import { formatScheduleDate, sessionTimeBounds } from '@/utils/explicitSchedule'

defineProps({
  title: String,
  sourceDate: String,
  frequency: String,
  until: String,
  maximum: String,
  customize: Boolean,
  dates: Array,
  sessionsFor: Function,
  openControl: String,
  error: String,
})
const emit = defineEmits([
  'update:until',
  'update:customize',
  'toggle-control',
  'set-time',
  'cancel',
  'save',
])
</script>
<template>
  <section
    class="schedule-inline-card schedule-repeat-panel"
    aria-labelledby="schedule-repeat-title"
  >
    <h3 id="schedule-repeat-title" tabindex="-1">{{ title }}</h3>
    <div class="schedule-inline-fields">
      <ScheduleDatePicker
        :model-value="until"
        label="Repeat until"
        :minimum="sourceDate"
        :maximum="maximum"
        :open="openControl === 'repeat-until'"
        @toggle="emit('toggle-control', 'repeat-until')"
        @update:model-value="emit('update:until', $event)"
      />
    </div>
    <p
      v-if="frequency === 'monthly' && Number(sourceDate.slice(-2)) > 28"
      class="schedule-muted schedule-inline-hint"
    >
      Months without day {{ Number(sourceDate.slice(-2)) }} are skipped.
    </p>
    <template v-if="dates.length">
      <label class="schedule-check"
        ><input
          type="checkbox"
          :checked="customize"
          @change="emit('update:customize', $event.target.checked)"
        />Set different times</label
      >
      <div v-if="customize" class="schedule-repeat-drafts">
        <div v-for="date in dates" :key="date" class="schedule-repeat-draft">
          <strong>{{
            formatScheduleDate(date, {
              weekday: 'short',
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })
          }}</strong>
          <div class="schedule-repeat-slots">
            <div
              v-for="(slot, index) in sessionsFor(date)"
              :key="index"
              class="schedule-repeat-times"
            >
              <ScheduleTimeDropdown
                v-for="field in ['startTime', 'endTime']"
                :key="field"
                :model-value="slot[field]"
                :label="field === 'startTime' ? 'Start time' : 'End time'"
                :anchor="slot.startTime"
                v-bind="sessionTimeBounds(sessionsFor(date), index, field)"
                :open="openControl === `${date}-${index}-${field}`"
                @toggle="emit('toggle-control', `${date}-${index}-${field}`)"
                @update:model-value="emit('set-time', date, index, field, $event)"
              />
            </div>
          </div>
        </div>
      </div>
    </template>
    <p v-else-if="until" class="schedule-muted schedule-inline-hint">
      No repeat dates fit in this period. Choose a later end date.
    </p>
    <p v-if="error" class="schedule-error" role="alert">{{ error }}</p>
    <div class="schedule-inline-actions">
      <button type="button" class="schedule-link" @click="emit('cancel')">Cancel</button
      ><button
        type="button"
        class="schedule-primary"
        :disabled="!dates.length"
        @click="emit('save')"
      >
        {{
          dates.length
            ? `Add ${dates.length} ${dates.length === 1 ? 'date' : 'dates'}`
            : 'Add dates'
        }}
      </button>
    </div>
  </section>
</template>
