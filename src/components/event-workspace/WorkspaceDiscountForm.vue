<script setup>
import { fieldIconStyle, pngIconUrl } from '@/constants/pngIcons'
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import EventPublishedDialog from '@/components/EventPublishedDialog.vue'
import WorkspacePromoterField from './WorkspacePromoterField.vue'
import WorkspaceDiscountCaption from './WorkspaceDiscountCaption.vue'
import { useRoute, useRouter } from 'vue-router'
import { useSlug } from '@/composables/useSlug'
import { freshDiscount, validateDiscount } from './promotionModel'
import { discountToApi } from './discountFormat'
import { saveEventDiscount, operationsError } from '@/services/eventOperationsService'

const props = defineProps({
  eventId: [Number, String],
  overview: Object,
  codes: Array,
  loading: Boolean,
  loadError: String,
})
const emit = defineEmits(['navigate', 'notify'])
const route = useRoute()
const router = useRouter()
const { generateSlug } = useSlug()
const eventUrl = computed(
  () =>
    new URL(
      router.resolve({
        name: 'event-details',
        params: { id: props.eventId, slug: generateSlug(props.overview.event?.title || 'event') },
      }).href,
      window.location.origin,
    ).href,
)
const created = ref(null)
const editing = computed(() => route.query.screen === 'edit-discount')
const offer = reactive(freshDiscount())
const saving = ref(false)
const error = ref('')
const savingDialog = ref(null)
let soundContext
function prepareSound() {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext
    if (AudioContext && !soundContext) soundContext = new AudioContext()
    soundContext?.resume()?.catch(() => {})
  } catch {
    /* Audio support must never block saving. */
  }
}
function playConfirmation() {
  if (!soundContext || soundContext.state !== 'running') return
  try {
    const tone = soundContext.createOscillator()
    const volume = soundContext.createGain()
    const now = soundContext.currentTime
    tone.type = 'sine'
    tone.frequency.setValueAtTime(880, now)
    volume.gain.setValueAtTime(0, now)
    volume.gain.linearRampToValueAtTime(0.06, now + 0.01)
    volume.gain.exponentialRampToValueAtTime(0.001, now + 0.24)
    tone.connect(volume)
    volume.connect(soundContext.destination)
    tone.start(now)
    tone.stop(now + 0.25)
    tone.onended = () => {
      tone.disconnect()
      volume.disconnect()
    }
  } catch {
    /* Confirmation stays available when sound is unavailable. */
  }
}
watch(saving, async (pending) => {
  if (pending) {
    await nextTick()
    if (saving.value) savingDialog.value?.showModal()
  } else savingDialog.value?.close()
})
onBeforeUnmount(() => {
  savingDialog.value?.close()
  soundContext?.close()?.catch(() => {})
})
const tickets = computed(() =>
  (props.overview.ticket_types || [])
    .filter((ticket) => !ticket.is_registration)
    .map((ticket) => ({ key: String(ticket.id), label: ticket.name })),
)
let initialized = ''
watch(
  () => [props.eventId, route.query.screen, route.query.code, props.codes, props.loading],
  () => {
    const key = `${props.eventId}:${route.query.screen}:${route.query.code || ''}`
    if (initialized === key) return
    const record = editing.value ? props.codes.find((code) => code.code === route.query.code) : null
    if (editing.value && !record) return
    Object.assign(
      offer,
      freshDiscount(),
      { value: 15, limit: 100 },
      record ? { ...record, eligible: [...record.eligible] } : {},
    )
    initialized = key
    error.value = ''
  },
  { immediate: true },
)
const missing = computed(
  () =>
    editing.value && !props.loading && !props.codes.some((code) => code.code === route.query.code),
)
function closeEditor() {
  emit('navigate', { view: 'promo' })
}
function chooseTickets(key, checked) {
  offer.eligible =
    key === 'all'
      ? checked
        ? ['all']
        : []
      : checked
        ? [...new Set([...offer.eligible.filter((value) => value !== 'all'), key])]
        : offer.eligible.filter((value) => value !== key)
}
async function saveDiscount() {
  if (created.value || saving.value || props.loading || props.loadError || missing.value) return
  if (!editing.value) offer.type = 'percent'
  offer.code = offer.code.trim().toUpperCase()
  error.value = validateDiscount(offer, props.codes, editing.value ? offer.code : null)
  if (!error.value && offer.type === 'percent' && !Number.isInteger(Number(offer.value)))
    error.value = 'Enter a whole-number percentage.'
  if (error.value) return
  if (!editing.value) prepareSound()
  saving.value = true
  try {
    await saveEventDiscount(props.eventId, discountToApi(offer), editing.value ? offer.id : null)
    if (editing.value) {
      emit('notify', 'Discount code updated.')
      closeEditor()
    } else {
      savingDialog.value?.close()
      playConfirmation()
      created.value = { ...offer }
    }
  } catch (failure) {
    error.value = operationsError(
      failure,
      "We couldn't save this code. Your form is still here. Please try again.",
    )
  } finally {
    saving.value = false
  }
}
</script>
<template>
  <section
    class="rh-screen rh-d13 rh-discount-form-page"
    data-route="discount-create"
    aria-labelledby="rh35-header-title"
  >
    <p v-if="loadError" role="alert" class="rh-note">
      {{ loadError }} Return to discount codes and try again.
    </p>
    <p v-else-if="loading" role="status" class="rh-note">Getting your discount codes ready...</p>
    <p v-else-if="missing" role="alert" class="rh-note">
      This code wasn't found on the current page. Return to discount codes and select it again.
    </p>
    <div v-if="!missing" class="rh-d13-editor">
      <form id="rh-d13-form" :aria-busy="saving" @submit.prevent="saveDiscount">
        <fieldset :disabled="saving || Boolean(created)" class="rh-discount-fields">
          <div class="rh-d13-form-grid">
            <div class="rh-d13-form-main">
              <div class="rh-d13-form-section">
                <label class="rh-field" for="rh35-d13-name"
                  ><span>What would you like to call it?</span
                  ><input
                    :style="fieldIconStyle('ticket')"
                    class="rh-field-icon"
                    id="rh35-d13-name"
                    autofocus
                    v-model="offer.name"
                    maxlength="60"
                    name="name"
                    placeholder="e.g. A little saving for friends"
                    required=""
                /></label>
                <label class="rh-field" for="rh36-d13-partner"
                  ><span
                    >What is the name of the creator you're working with? <em>Optional</em></span
                  ><input
                    :style="fieldIconStyle('user')"
                    class="rh-field-icon"
                    id="rh36-d13-partner"
                    v-model="offer.partner"
                    maxlength="70"
                    name="partner"
                    placeholder="e.g. Sydney Talker, Taaooma"
                /></label>
                <WorkspacePromoterField
                  :event-id="eventId"
                  v-model="offer.promoter_id"
                  :current="offer.promoter"
                />
                <label class="rh-field" for="rh-d13-code"
                  ><span>What code will guests enter?</span
                  ><input
                    :style="fieldIconStyle('discount')"
                    class="rh-field-icon"
                    autocomplete="off"
                    id="rh-d13-code"
                    :disabled="Boolean(editing && offer.used)"
                    v-model="offer.code"
                    maxlength="20"
                    name="code"
                    placeholder="e.g. FRIENDS15"
                    required=""
                  /><small>Use 3 to 20 letters, numbers or hyphens.</small></label
                >

                <label class="rh-field" for="rh-d13-value"
                  ><span id="rh-d13-amount-label">{{
                    offer.type === 'percent'
                      ? 'What percentage should guests save?'
                      : 'How much should guests save?'
                  }}</span
                  ><input
                    :style="fieldIconStyle(offer.type === 'percent' ? 'discount' : 'wallet')"
                    class="rh-field-icon"
                    id="rh-d13-value"
                    :disabled="Boolean(editing && offer.used)"
                    v-model="offer.value"
                    inputmode="decimal"
                    :max="offer.type === 'percent' ? 100 : 1000000"
                    min="1"
                    name="value"
                    placeholder="15"
                    required=""
                    :step="offer.type === 'fixed' ? '0.01' : '1'"
                    type="number"
                /></label>
              </div>
              <div class="rh-d13-form-section">
                <h3 class="rh-discount-section-title">Tickets and uses</h3>
                <fieldset class="rh36-ticket-picker rh36-ticket-picker-main" id="rh-d13-eligible">
                  <legend>Which tickets can guests use it for?</legend>
                  <div class="rh36-ticket-options">
                    <label
                      v-for="ticket in [{ key: 'all', label: 'All tickets' }, ...tickets]"
                      :key="ticket.key"
                      :class="{ selected: offer.eligible.includes(ticket.key) }"
                      ><input
                        type="checkbox"
                        :checked="offer.eligible.includes(ticket.key)"
                        @change="chooseTickets(ticket.key, $event.target.checked)"
                      /><img
                        :src="pngIconUrl('ticket')"
                        width="18"
                        height="18"
                        alt=""
                        aria-hidden="true"
                      /><span>{{ ticket.label }}</span></label
                    >
                  </div>
                  <small>You can choose one or more ticket types.</small>
                </fieldset>
                <label class="rh-field" for="rh-d13-limit"
                  ><span>How many times can guests use this code?</span
                  ><input
                    :style="fieldIconStyle('people')"
                    class="rh-field-icon"
                    id="rh-d13-limit"
                    v-model="offer.limit"
                    inputmode="numeric"
                    max="100000"
                    min="1"
                    name="limit"
                    required=""
                    step="1"
                    type="number"
                  /><small
                    >Each order counts as one use, even if it includes several tickets.</small
                  ></label
                >
              </div>
              <div class="rh-d13-form-section">
                <h3 class="rh-discount-section-title">Dates</h3>
                <div class="rh-d13-inline-fields">
                  <label class="rh-field" for="rh-d13-start"
                    ><span>When can guests start using it? <em>Optional</em></span
                    ><input
                      :style="fieldIconStyle('calendar')"
                      class="rh-field-icon"
                      id="rh-d13-start"
                      :max="offer.end || undefined"
                      v-model="offer.start"
                      name="start"
                      type="date"
                    /><small>Leave blank to start immediately. Dates use UTC.</small></label
                  >
                  <label class="rh-field" for="rh-d13-end"
                    ><span>When should guests stop using it? <em>Optional</em></span
                    ><input
                      :style="fieldIconStyle('calendar')"
                      class="rh-field-icon"
                      id="rh-d13-end"
                      :min="
                        editing
                          ? offer.start || undefined
                          : [offer.start, new Date().toISOString().slice(0, 10)].sort().at(-1)
                      "
                      v-model="offer.end"
                      name="end"
                      type="date"
                    /><small
                      >Leave blank for no end date. Ends at midnight UTC after this date.</small
                    ></label
                  >
                </div>
              </div>
              <div v-if="error" class="rh-d13-error" id="rh-d13-error" role="alert">
                {{ error }}
              </div>
              <div class="rh-d13-form-actions">
                <button
                  class="rh-button rh-button-dark"
                  id="rh-d13-save"
                  type="submit"
                  :disabled="saving || loading || Boolean(loadError)"
                >
                  {{
                    saving
                      ? 'Saving discount...'
                      : editing
                        ? 'Save changes'
                        : 'Create discount code'
                  }}</button
                ><button
                  class="rh-button rh-button-outline"
                  id="rh-d13-cancel"
                  :disabled="saving"
                  @click="closeEditor"
                  type="button"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </fieldset>
      </form>
    </div>
  </section>
  <dialog
    ref="savingDialog"
    class="discount-saving"
    aria-labelledby="discount-saving-label"
    @cancel.prevent
  >
    <span class="discount-saving-spinner" aria-hidden="true"></span>
    <p id="discount-saving-label" role="status">Saving your discount code…</p>
  </dialog>
  <EventPublishedDialog
    v-if="created"
    variant="discount"
    :title="overview.event?.title"
    :image="overview.event?.cover_image"
    :url="eventUrl"
    @close="closeEditor"
    @promote="closeEditor"
  >
    <template #description>
      <WorkspaceDiscountCaption
        :discount="created"
        :event-name="overview.event?.title"
        :tickets="tickets"
      />
    </template>
  </EventPublishedDialog>
</template>
<style scoped>
.discount-saving {
  position: fixed;
  inset: 0;
  margin: auto;
  padding: 24px;
  border: 0;
  background: transparent;
  color: var(--ds-color-text);
  text-align: center;
}
.discount-saving::backdrop {
  background: rgb(255 255 255 / 65%);
  backdrop-filter: blur(5px);
}
.discount-saving-spinner {
  display: block;
  width: 32px;
  height: 32px;
  margin: 0 auto 12px;
  border: 3px solid var(--ds-color-brand-soft);
  border-top-color: var(--ds-color-brand);
  border-radius: 50%;
  animation: discount-saving-spin 700ms linear infinite;
}
@keyframes discount-saving-spin {
  to {
    transform: rotate(360deg);
  }
}
@media (prefers-reduced-motion: reduce) {
  .discount-saving-spinner {
    animation: none;
  }
}
.rh-discount-form-page {
  --rh-auth-section-gap: 24px;
  --rh-auth-card-gap: 32px;
  width: 100%;
  margin: 0 !important;
  color: var(--ds-color-text);
  box-sizing: border-box;
}
.rh-discount-section-title {
  margin: 0;
  font-size: var(--ds-size-body);
  font-weight: 600;
}
.rh-discount-form-page #rh-d13-form .rh-d13-form-section:first-child {
  padding-top: var(--ds-space-8);
}
.rh-discount-form-page #rh-d13-eligible {
  border: 0;
  padding: 0;
  margin: 0;
  min-width: 0;
}
.rh-discount-form-page #rh-d13-eligible legend {
  padding: 0;
  margin-bottom: var(--ds-space-8);
  font-size: var(--ds-size-body);
}
.rh-discount-form-page #rh-d13-eligible .rh36-ticket-options {
  display: grid;
  gap: 12px;
  margin-bottom: 12px;
}
.rh-discount-form-page #rh-d13-eligible label {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 56px;
  padding: 16px;
  border: 1px solid var(--ds-color-border);
  border-radius: var(--ds-radius-control);
  cursor: pointer;
}
.rh-discount-form-page #rh-d13-eligible label.selected {
  border-color: var(--ds-color-selection-border);
  background: var(--ds-color-selection-soft);
}
.rh-discount-form-page #rh-d13-eligible input {
  width: 16px;
  height: 16px;
  flex: none;
  accent-color: var(--ds-color-brand);
}
.rh-discount-form-page #rh-d13-eligible small {
  color: var(--ds-color-text-secondary);
  font-size: var(--ds-size-small);
}

.rh-discount-fields {
  border: 0;
  margin: 0;
  padding: 0;
  min-width: 0;
}
.rh-discount-form-page .rh-d13-editor {
  width: 100%;
  max-width: none;
  padding: 0 0 var(--ds-space-32);
}
.rh-discount-form-page .rh-d13-form-grid {
  grid-template-columns: minmax(0, 1fr);
}
.rh-discount-form-page #rh-d13-form .rh-d13-form-main {
  padding: 0 0 var(--ds-space-32);
}
.rh-discount-form-page .rh-d13-form-section {
  display: grid;
  gap: var(--rh-auth-section-gap);
  padding: var(--rh-auth-section-gap) 0;
}
.rh-discount-form-page #rh-d13-form .rh-field > span,
.rh-discount-form-page #rh-d13-eligible legend,
.rh-discount-form-page #rh-d13-eligible label > span {
  font-size: var(--ds-size-body);
  font-weight: var(--ds-weight-medium);
  line-height: 1.5;
  color: color-mix(in srgb, var(--ds-color-text) 80%, transparent);
}
.rh-discount-form-page .rh-d13-form-section > .rh-field {
  margin: 0;
  max-width: none;
}
.rh-discount-form-page #rh-d13-form .rh-field {
  max-width: none;
  margin: 0;
  gap: var(--ds-space-8);
}
.rh-discount-form-page #rh-d13-form .rh-field > small {
  margin: 0;
}
.rh-discount-form-page .rh-d13-inline-fields {
  grid-template-columns: minmax(0, 1fr);
  margin: 0;
  gap: var(--rh-auth-section-gap);
}
.rh-discount-form-page .rh-d13-form-actions {
  margin-top: var(--rh-auth-section-gap);
}
.rh-discount-form-page #rh-d13-form :is(input:not([type='checkbox']), select) {
  width: 100%;
  max-width: none;
  min-height: 50px;
  padding: 12px 16px;
  font-size: var(--ds-size-body);
  color: color-mix(in srgb, var(--ds-color-text) 70%, transparent);
  border-color: color-mix(in srgb, var(--ds-color-border-control) 12%, transparent);
  background: color-mix(in srgb, var(--ds-color-surface-subtle) 14%, white);
  box-shadow: none;
  transition:
    border-color 120ms ease,
    background-color 120ms ease,
    box-shadow 120ms ease,
    transform 120ms ease;
}
.rh-discount-form-page #rh-d13-form input::placeholder {
  color: var(--ds-color-text-muted);
  opacity: 0.5;
  transition: opacity 120ms ease;
}
.rh-discount-form-page #rh-d13-form :is(input:not([type='checkbox']), select):hover:not(:disabled) {
  border-color: color-mix(in srgb, var(--ds-color-border-control) 45%, transparent);
}
.rh-discount-form-page #rh-d13-form :is(input:not([type='checkbox']), select):focus {
  color: var(--ds-color-text);
  border-color: var(--ds-color-focus) !important;
  background: var(--ds-color-surface);
  box-shadow: 0 0 0 1px rgb(191 24 91 / 6%) !important;
  transform: translateY(-0.25px);
}
.rh-discount-form-page #rh-d13-form input:focus::placeholder {
  opacity: 0.9;
}
@media (prefers-reduced-motion: reduce) {
  .rh-discount-form-page #rh-d13-form :is(input, select),
  .rh-discount-form-page #rh-d13-form :is(input, select):focus,
  .rh-discount-form-page #rh-d13-form input::placeholder {
    transition: none;
    transform: none;
  }
}
@media (max-width: 760px) {
  .rh-discount-form-page .rh-d13-inline-fields {
    gap: var(--rh-auth-section-gap);
  }
  .rh-discount-form-page .rh-d13-form-section {
    gap: var(--rh-auth-section-gap);
    padding: var(--rh-auth-section-gap) 0;
  }
  .rh-discount-form-page #rh-d13-form .rh-d13-form-section:first-child {
    padding-top: var(--ds-space-8);
  }
  .rh-discount-form-page .rh-d13-form-actions {
    margin-top: var(--rh-auth-section-gap);
  }
}
</style>
