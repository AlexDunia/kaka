<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { getEventPromoters, saveEventPromoter } from '@/services/eventPromoterService'
import { operationsError } from '@/services/eventOperationsService'

const props = defineProps({
  eventId: [Number, String],
  modelValue: [Number, String],
  current: Object,
  disabled: Boolean,
})
const emit = defineEmits(['update:modelValue'])
const promoters = ref([]),
  page = ref(0),
  lastPage = ref(1),
  busy = ref(false),
  error = ref('')
const name = ref(''),
  editing = ref(false)
const selected = computed(() => promoters.value.find((p) => p.id === Number(props.modelValue)))
const unavailable = computed(() => busy.value || props.disabled)
function renameSelected() {
  editing.value = true
  name.value = selected.value.name
}
function cancelRename() {
  editing.value = false
  name.value = ''
}
let controller,
  version = 0
async function load(nextPage = 1) {
  const request = ++version
  controller?.abort()
  controller = new AbortController()
  busy.value = true
  error.value = ''
  try {
    const result = await getEventPromoters(props.eventId, nextPage, controller.signal)
    if (request !== version) return
    promoters.value = [
      ...new Map([...promoters.value, ...result.data].map((p) => [p.id, p])).values(),
    ]
    page.value = result.current_page
    lastPage.value = result.last_page
  } catch (e) {
    if (request === version && e.code !== 'ERR_CANCELED') error.value = operationsError(e)
  } finally {
    if (request === version) busy.value = false
  }
}
watch(
  () => props.eventId,
  () => {
    promoters.value = props.current ? [props.current] : []
    page.value = 0
    name.value = ''
    editing.value = false
    void load()
  },
  { immediate: true },
)
watch(
  () => props.current,
  (p) => {
    if (p && !promoters.value.some((item) => item.id === p.id)) promoters.value.push(p)
  },
)
async function save(rename = false) {
  if (unavailable.value || !name.value.trim()) return
  const request = version,
    eventId = props.eventId,
    id = rename ? props.modelValue : null
  busy.value = true
  error.value = ''
  try {
    const promoter = await saveEventPromoter(eventId, name.value.trim(), id)
    if (request !== version) return
    promoters.value = [...promoters.value.filter((p) => p.id !== promoter.id), promoter]
    emit('update:modelValue', promoter.id)
    name.value = ''
    editing.value = false
  } catch (e) {
    if (request === version) error.value = operationsError(e)
  } finally {
    if (request === version) busy.value = false
  }
}
onBeforeUnmount(() => {
  version++
  controller?.abort()
})
</script>

<template>
  <div class="rh-field">
    <label
      ><span>Promoter <em>Optional</em></span>
      <select
        :value="modelValue ?? ''"
        :disabled="unavailable"
        @change="
          emit('update:modelValue', $event.target.value ? Number($event.target.value) : null)
        "
      >
        <option value="">No promoter</option>
        <option v-for="p in promoters" :key="p.id" :value="p.id">{{ p.name }}</option>
      </select>
    </label>
    <small>A name is all you need. This person or organisation does not need an account.</small>
    <button
      v-if="page < lastPage"
      class="rh-button"
      type="button"
      :disabled="unavailable"
      @click="load(page + 1)"
    >
      Load more names
    </button>
    <button
      v-if="selected && !editing"
      class="rh-button"
      type="button"
      :disabled="unavailable"
      @click="renameSelected"
    >
      Rename promoter
    </button>
    <label
      ><span>{{ editing ? 'New display name' : 'Add a promoter' }}</span>
      <input v-model="name" maxlength="100" :disabled="unavailable" autocomplete="off" />
    </label>
    <button
      class="rh-button"
      type="button"
      :disabled="unavailable || !name.trim()"
      @click="save(editing)"
    >
      {{ editing ? 'Save name' : 'Add name' }}
    </button>
    <button
      v-if="editing"
      class="rh-button"
      type="button"
      :disabled="unavailable"
      @click="cancelRename"
    >
      Cancel rename
    </button>
    <p v-if="error" role="alert">
      {{ error }}
      <button type="button" class="rh-button" :disabled="unavailable" @click="load(page || 1)">
        Try again
      </button>
    </p>
  </div>
</template>
