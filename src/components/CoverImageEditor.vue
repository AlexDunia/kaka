<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, useId, watch } from 'vue'
import {
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowPathIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  ArrowsPointingInIcon,
  ArrowsPointingOutIcon,
} from '@heroicons/vue/24/outline'
import {
  automaticCoverPresentation,
  coverImageStyle,
  coverOverflow,
  draggedCoverPresentation,
  normalizeCoverPresentation,
} from '@/utils/coverPresentation'

const props = defineProps({
  src: { type: String, required: true },
  alt: String,
  modelValue: { type: Object, default: null },
})
const emit = defineEmits(['update:modelValue'])
const frame = ref(null)
const helpId = useId()
const dimensions = reactive({ width: 0, height: 0, frameWidth: 0, frameHeight: 0 })
const settings = ref(normalizeCoverPresentation(props.modelValue))
const failed = ref(false)
const retry = ref(0)
const drag = ref(null)
let observer
const overflow = computed(() =>
  coverOverflow(dimensions.width, dimensions.height, dimensions.frameWidth, dimensions.frameHeight),
)
const canMove = computed(
  () =>
    settings.value.fit === 'cover' &&
    !failed.value &&
    (overflow.value.x > 1 || overflow.value.y > 1),
)
const shape = computed(() =>
  !dimensions.width
    ? ''
    : dimensions.height > dimensions.width
      ? 'Portrait'
      : dimensions.width > dimensions.height
        ? 'Landscape'
        : 'Square',
)
const imageStyle = computed(() => coverImageStyle(settings.value))

function update(value) {
  settings.value = normalizeCoverPresentation(value)
  emit('update:modelValue', { ...settings.value })
}
function loaded(event) {
  failed.value = false
  dimensions.width = event.target.naturalWidth
  dimensions.height = event.target.naturalHeight
  measure()
  if (!props.modelValue) update(automaticCoverPresentation(dimensions.width, dimensions.height))
}
function measure() {
  const bounds = frame.value?.getBoundingClientRect()
  dimensions.frameWidth = bounds?.width || 0
  dimensions.frameHeight = bounds?.height || 0
}
function changeFit(fit) {
  cancelDrag()
  update({ ...settings.value, fit })
}
function retryImage() {
  failed.value = false
  retry.value++
}
function blocked(direction) {
  const { x, y } = settings.value
  return (
    !canMove.value ||
    (direction === 'left'
      ? overflow.value.x <= 1 || x >= 100
      : direction === 'right'
        ? overflow.value.x <= 1 || x <= 0
        : direction === 'up'
          ? overflow.value.y <= 1 || y >= 100
          : overflow.value.y <= 1 || y <= 0)
  )
}
function move(direction) {
  if (blocked(direction)) return
  const next = { ...settings.value }
  if (direction === 'left') next.x += 10
  if (direction === 'right') next.x -= 10
  if (direction === 'up') next.y += 10
  if (direction === 'down') next.y -= 10
  update(next)
}
function startDrag(event) {
  if (!canMove.value || !event.isPrimary || event.button !== 0) return
  event.preventDefault()
  frame.value.focus({ preventScroll: true })
  drag.value = {
    id: event.pointerId,
    clientX: event.clientX,
    clientY: event.clientY,
    start: { ...settings.value },
    overflow: { ...overflow.value },
  }
  frame.value.setPointerCapture(event.pointerId)
}
function dragMove(event) {
  if (!drag.value || drag.value.id !== event.pointerId) return
  settings.value = draggedCoverPresentation(
    drag.value.start,
    event.clientX - drag.value.clientX,
    event.clientY - drag.value.clientY,
    drag.value.overflow,
  )
}
function endDrag(event) {
  if (!drag.value || drag.value.id !== event.pointerId) return
  const id = drag.value.id
  drag.value = null
  if (frame.value?.hasPointerCapture(id)) frame.value.releasePointerCapture(id)
  update(settings.value)
}
function cancelDrag() {
  if (!drag.value) return
  const { id, start } = drag.value
  drag.value = null
  settings.value = start
  if (frame.value?.hasPointerCapture(id)) frame.value.releasePointerCapture(id)
}
function keys(event) {
  const direction = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }[
    event.key
  ]
  if (direction && canMove.value) {
    event.preventDefault()
    move(direction)
  }
  if (event.key === 'Escape') cancelDrag()
}
watch(
  () => props.src,
  () => {
    cancelDrag()
    dimensions.width = dimensions.height = 0
    failed.value = false
    settings.value = normalizeCoverPresentation(props.modelValue)
  },
)
watch(
  () => props.modelValue,
  (value) => {
    if (!drag.value) settings.value = normalizeCoverPresentation(value)
  },
  { deep: true },
)
onMounted(() => {
  observer = new ResizeObserver(measure)
  observer.observe(frame.value)
  measure()
})
onBeforeUnmount(() => {
  cancelDrag()
  observer?.disconnect()
})
</script>

<template>
  <div class="cover-editor" @click.stop>
    <div
      ref="frame"
      class="cover-editor-frame"
      :class="{ 'can-move': canMove, dragging: drag }"
      :tabindex="canMove ? 0 : undefined"
      role="group"
      aria-label="Cover image position"
      :aria-describedby="canMove ? helpId : undefined"
      :style="{ touchAction: canMove ? 'none' : 'auto' }"
      @pointerdown="startDrag"
      @pointermove="dragMove"
      @pointerup="endDrag"
      @pointercancel="cancelDrag"
      @lostpointercapture="cancelDrag"
      @keydown="keys"
    >
      <img
        v-show="!failed"
        :key="retry"
        :src="src"
        :alt="alt"
        :style="imageStyle"
        draggable="false"
        @load="loaded"
        @error="failed = true"
      />
      <div v-if="failed" class="cover-editor-error">
        <span>We could not load this image.</span>
        <button type="button" @click="retryImage">Try again</button>
      </div>
    </div>
    <div class="cover-editor-toolbar">
      <div class="cover-editor-modes" role="group" aria-label="Cover image display">
        <button
          type="button"
          :aria-pressed="settings.fit === 'contain'"
          :disabled="failed"
          title="Show the whole image"
          @click="changeFit('contain')"
        >
          <ArrowsPointingInIcon aria-hidden="true" />
          Fit
        </button>
        <button
          type="button"
          :aria-pressed="settings.fit === 'cover'"
          :disabled="failed"
          title="Fill the frame"
          @click="changeFit('cover')"
        >
          <ArrowsPointingOutIcon aria-hidden="true" />
          Fill
        </button>
      </div>
      <span
        v-if="shape"
        class="cover-editor-shape"
        :title="`${dimensions.width} × ${dimensions.height} pixels`"
        >{{ shape }}</span
      >
    </div>
    <div v-if="canMove" class="cover-editor-position">
      <p :id="helpId">Drag the image or use the arrows.</p>
      <div class="cover-editor-arrows" role="group" aria-label="Move cover image">
        <button
          type="button"
          aria-label="Move image left"
          :disabled="blocked('left')"
          @click="move('left')"
        >
          <ArrowLeftIcon aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Move image up"
          :disabled="blocked('up')"
          @click="move('up')"
        >
          <ArrowUpIcon aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Center image"
          @click="update({ ...settings, x: 50, y: 50 })"
        >
          <ArrowPathIcon aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Move image down"
          :disabled="blocked('down')"
          @click="move('down')"
        >
          <ArrowDownIcon aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Move image right"
          :disabled="blocked('right')"
          @click="move('right')"
        >
          <ArrowRightIcon aria-hidden="true" />
        </button>
      </div>
    </div>
  </div>
</template>

<style src="@/styles/cover-image-editor.css"></style>
