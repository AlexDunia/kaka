<script setup>
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import QrcodeVue from 'qrcode.vue'
import { drawQrExport, qrFlyerLayout, dragQrPosition } from '@/utils/eventQrExport'
import { DocumentDuplicateIcon, XMarkIcon } from '@/components/icons/pngIcons'
import { getEventShareLinks, createEventShareLink } from '@/services/dashboardShareService'
import { mergeShareLinks, platformFor } from '@/components/event-workspace/promotionModel'
const props = defineProps({
  eventId: [Number, String],
  title: String,
  cover: String,
  url: String,
  owner: Boolean,
})
const share = ref(null),
  poster = ref(null),
  qr = ref(null),
  canvas = ref(null)
const links = ref([]),
  busy = ref(false),
  message = ref(''),
  loaded = ref(false)
const apps = [
  ['whatsapp', 'WhatsApp'],
  ['facebook', 'Facebook'],
  ['x', 'X'],
  ['telegram', 'Telegram'],
  ['linkedin', 'LinkedIn'],
  ['email', 'Email'],
  ['instagram', 'Instagram'],
  ['tiktok', 'TikTok'],
]
function linkFor(key) {
  const link = links.value.find((link) => platformFor(link).key === key)
  const url = new URL(props.url)
  if (props.owner && link) url.searchParams.set('src', link.source_code)
  return url.href
}
async function openShare() {
  message.value = ''
  links.value = []
  loaded.value = false
  share.value.showModal()
  if (!props.owner) return
  busy.value = true
  try {
    links.value = mergeShareLinks([], await getEventShareLinks(props.eventId))
    loaded.value = true
  } catch {
    message.value = 'We couldn’t load your sharing links. Close this panel and try again.'
  } finally {
    busy.value = false
  }
}
async function generate() {
  if (busy.value || !loaded.value) return
  busy.value = true
  message.value = ''
  try {
    for (const [key, label] of apps) {
      if (!links.value.some((link) => platformFor(link).key === key))
        links.value = mergeShareLinks(links.value, await createEventShareLink(props.eventId, label))
    }
    message.value = 'Your sharing links are ready. Each app now uses its own link.'
  } catch {
    message.value = 'Some links couldn’t be created. Try again to finish the remaining links.'
  } finally {
    busy.value = false
  }
}
async function copy(url = props.url) {
  try {
    await navigator.clipboard.writeText(url)
    message.value = 'Link copied. It’s ready to share.'
  } catch {
    message.value = 'We couldn’t copy the link. Select the event link and copy it.'
  }
}
function social(key) {
  const url = encodeURIComponent(linkFor(key)),
    title = encodeURIComponent(props.title)
  return {
    whatsapp: `https://wa.me/?text=${title}%20${url}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${url}`,
    x: `https://twitter.com/intent/tweet?text=${title}&url=${url}`,
    telegram: `https://t.me/share/url?url=${url}&text=${title}`,
    linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${url}`,
    email: `mailto:?subject=${title}&body=${url}`,
  }[key]
}
function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.onload = () => resolve(image)
    image.onerror = reject
    const source = new URL(src, window.location.origin)
    // Local Laravel storage is served through Vite, keeping canvas exports same-origin.
    image.src =
      import.meta.env.DEV &&
      source.hostname === window.location.hostname &&
      source.pathname.startsWith('/storage/')
        ? `${source.pathname}${source.search}`
        : source.href
  })
}
const exportMode = ref('qr')
const qrPosition = ref({ x: 0.96, y: 0.96 })
const qrSize = ref(0.22)
const flyerImage = shallowRef(null)
const preview = ref(null)
const posterLoading = ref(false)
const posterExporting = ref(false)
const posterMessage = ref('')
const positionStatus = ref('')
const dragging = ref(false)
const layout = computed(() =>
  flyerImage.value
    ? qrFlyerLayout(
        flyerImage.value.naturalWidth,
        flyerImage.value.naturalHeight,
        qrPosition.value,
        qrSize.value,
      )
    : null,
)
const qrBitmapSize = computed(() => Math.max(1200, layout.value?.qrSize || 0))
const posterReady = computed(
  () => !posterLoading.value && (exportMode.value === 'qr' || Boolean(flyerImage.value)),
)
const positionStyle = computed(() =>
  layout.value
    ? {
        left: `${(layout.value.x / layout.value.width) * 100}%`,
        top: `${(layout.value.y / layout.value.height) * 100}%`,
        width: `${(layout.value.qrSize / layout.value.width) * 100}%`,
        height: `${(layout.value.qrSize / layout.value.height) * 100}%`,
      }
    : {},
)
let posterRequest = 0
let drag = null
async function renderPoster() {
  const request = ++posterRequest
  drag = null
  dragging.value = false
  posterMessage.value = ''
  posterLoading.value = false
  if (exportMode.value === 'qr' || flyerImage.value) return
  posterLoading.value = true
  try {
    if (!props.cover) throw new Error('Missing flyer')
    const image = await loadImage(props.cover)
    if (request !== posterRequest) return
    qrFlyerLayout(image.naturalWidth, image.naturalHeight, qrPosition.value, qrSize.value)
    flyerImage.value = image
  } catch {
    if (request === posterRequest)
      posterMessage.value =
        "We couldn't open this flyer. Try again, or save the QR code on its own. Flyers can be up to 8,192 pixels per side and 32 megapixels."
  } finally {
    if (request === posterRequest) posterLoading.value = false
  }
}
async function openPoster() {
  posterMessage.value = ''
  poster.value.showModal()
  await renderPoster()
}
function closePoster() {
  if (posterExporting.value) return
  posterRequest++
  drag = null
  dragging.value = false
  poster.value.close()
  flyerImage.value = null
}
watch(
  () => [props.eventId, props.cover, props.url],
  () => {
    posterRequest++
    flyerImage.value = null
    qrPosition.value = { x: 0.96, y: 0.96 }
    if (poster.value?.open) void renderPoster()
  },
)
onBeforeUnmount(() => {
  posterRequest++
})
function startDrag(event) {
  if (posterExporting.value || event.button !== 0 || !layout.value) return
  event.preventDefault()
  event.currentTarget.focus({ preventScroll: true })
  const bounds = preview.value.getBoundingClientRect()
  drag = {
    id: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    position: { ...qrPosition.value },
    bounds,
  }
  event.currentTarget.setPointerCapture(event.pointerId)
  dragging.value = true
}
function moveDrag(event) {
  if (!drag || event.pointerId !== drag.id) return
  qrPosition.value = dragQrPosition(
    drag.position,
    event.clientX - drag.x,
    event.clientY - drag.y,
    layout.value,
    drag.bounds.width,
    drag.bounds.height,
  )
}
function announcePosition() {
  positionStatus.value = `QR code placed ${Math.round(qrPosition.value.x * 100)}% across and ${Math.round(qrPosition.value.y * 100)}% down the available space.`
}
function finishDrag(event) {
  if (!drag || event.pointerId !== drag.id) return
  if (event.type === 'pointercancel') qrPosition.value = drag.position
  drag = null
  dragging.value = false
  if (event.currentTarget.hasPointerCapture(event.pointerId))
    event.currentTarget.releasePointerCapture(event.pointerId)
  announcePosition()
}
function moveWithKeys(event) {
  const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
  if (!directions[event.key] || posterExporting.value) return
  event.preventDefault()
  const [x, y] = directions[event.key]
  const step = event.shiftKey ? 0.1 : 0.01
  qrPosition.value = {
    x: Math.max(0, Math.min(1, qrPosition.value.x + x * step)),
    y: Math.max(0, Math.min(1, qrPosition.value.y + y * step)),
  }
  announcePosition()
}
async function exportBlob() {
  await nextTick()
  const svg = new XMLSerializer().serializeToString(qr.value.querySelector('svg'))
  const svgUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  try {
    const qrImage = await loadImage(svgUrl)
    drawQrExport(canvas.value, qrImage, flyerImage.value, {
      mode: exportMode.value,
      position: qrPosition.value,
      size: qrSize.value,
    })
  } finally {
    URL.revokeObjectURL(svgUrl)
  }
  try {
    return await new Promise((resolve, reject) =>
      canvas.value.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('Image export failed'))),
        'image/png',
      ),
    )
  } finally {
    // The blob owns the saved pixels; release the large working bitmap after each export.
    if (canvas.value) canvas.value.width = canvas.value.height = 1
  }
}
async function printPoster() {
  if (!posterReady.value || posterExporting.value) return
  const printWindow = window.open('', '_blank')
  if (!printWindow) {
    posterMessage.value = 'Allow pop-ups for this site to print your image.'
    return
  }
  printWindow.opener = null
  posterExporting.value = true
  posterMessage.value = ''
  try {
    const blob = await exportBlob()
    const objectUrl = URL.createObjectURL(blob)
    printWindow.document.title = `Rush Hour Tickets - ${props.title}`
    const style = printWindow.document.createElement('style')
    style.textContent =
      '@page { margin: 10mm; } body { margin: 0; text-align: center; } img { max-width: 100%; max-height: 95vh; object-fit: contain; }'
    printWindow.document.head.append(style)
    const image = printWindow.document.createElement('img')
    image.alt = props.title
    image.onload = () => {
      URL.revokeObjectURL(objectUrl)
      printWindow.focus()
      printWindow.print()
    }
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      printWindow.close()
      posterMessage.value = "We couldn't open the print preview. Please try again."
    }
    image.src = objectUrl
    printWindow.document.body.append(image)
  } catch {
    printWindow.close()
    posterMessage.value =
      "We couldn't prepare the image for printing. Try again, or save the QR code on its own."
  } finally {
    posterExporting.value = false
  }
}
async function savePoster() {
  if (!posterReady.value || posterExporting.value) return
  posterExporting.value = true
  posterMessage.value = ''
  try {
    const blob = await exportBlob()
    const objectUrl = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.download = `Rush Hour ${exportMode.value === 'qr' ? 'QR' : 'Flyer'} - ${props.title.replace(/[^a-z0-9 -]/gi, '').slice(0, 80)}.png`
    a.href = objectUrl
    a.click()
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
    posterMessage.value = 'Your image is ready. Check your downloads.'
  } catch {
    posterMessage.value = "We couldn't save this image. Try again, or save the QR code on its own."
  } finally {
    posterExporting.value = false
  }
}

defineExpose({ openShare })
</script>
<template>
  <button v-if="owner" type="button" class="ep-secondary rh24-quiet-button" @click="openPoster">
    Print QR code
  </button>
  <dialog
    ref="share"
    class="ep-dialog"
    aria-labelledby="event-share-heading"
    @click="$event.target === share && share.close()"
  >
    <button
      class="ep-dialog-close ep-icon-button"
      aria-label="Close sharing"
      @click="share.close()"
    >
      <XMarkIcon />
    </button>
    <div class="ep-dialog-content">
      <h2 id="event-share-heading">Share this event</h2>
      <p>Invite someone to {{ title }}.</p>
      <div class="event-copy-row">
        <input
          :value="url"
          readonly
          aria-label="Event link"
          @focus="$event.target.select()"
        /><button
          class="ep-icon-button ep-secondary"
          aria-label="Copy event link"
          title="Copy event link"
          @click="copy()"
        >
          <DocumentDuplicateIcon />
        </button>
      </div>
      <div class="ep-share-links event-social-grid">
        <template v-for="[key, label] in apps" :key="key"
          ><a v-if="social(key)" :href="social(key)" target="_blank" rel="noopener noreferrer">{{
            label
          }}</a
          ><button v-else class="ep-secondary" @click="copy(linkFor(key))">
            {{ label }}
          </button></template
        >
      </div>
      <p>Instagram and TikTok copy a link you can paste into your post or profile.</p>
      <button
        v-if="owner"
        class="ep-primary"
        :disabled="busy || !loaded"
        @click="generate"
        :aria-busy="busy"
      >
        {{ busy ? 'Getting your links ready…' : 'Generate event links' }}
      </button>
      <p v-if="owner">See which links bring visitors and ticket buyers.</p>
      <p role="status">{{ message }}</p>
    </div>
  </dialog>
  <dialog
    ref="poster"
    class="ep-dialog event-poster-editor"
    aria-labelledby="event-poster-heading"
    @cancel.prevent="closePoster"
    @click="$event.target === poster && closePoster()"
  >
    <button
      class="ep-dialog-close ep-icon-button"
      aria-label="Close QR code"
      :disabled="posterExporting"
      @click="closePoster"
    >
      <XMarkIcon />
    </button>
    <div class="ep-dialog-content">
      <header class="event-export-heading">
        <h2 id="event-poster-heading">Your event, ready to share</h2>
        <p>Save your QR code, or place it anywhere on your flyer.</p>
      </header>
      <fieldset class="event-export-options" :disabled="posterExporting">
        <legend>What would you like to save?</legend>
        <label class="event-export-choice">
          <input v-model="exportMode" type="radio" value="qr" @change="renderPoster" />
          <span class="event-choice-art" aria-hidden="true"
            ><QrcodeVue :value="url" :size="48" render-as="svg" :margin="4"
          /></span>
          <span><strong>QR code only</strong><small>A clear QR code, ready to use.</small></span>
          <span class="event-choice-check" aria-hidden="true">✓</span>
        </label>
        <label class="event-export-choice">
          <input v-model="exportMode" type="radio" value="flyer" @change="renderPoster" />
          <span class="event-choice-art event-choice-flyer" aria-hidden="true">
            <img v-if="cover" :src="cover" alt="" /><QrcodeVue
              :value="url"
              :size="25"
              render-as="svg"
              :margin="4"
            />
          </span>
          <span
            ><strong>Flyer with QR code</strong><small>Move the code to a clear spot.</small></span
          >
          <span class="event-choice-check" aria-hidden="true">✓</span>
        </label>
      </fieldset>
      <div class="event-export-workspace" :class="{ 'is-qr-only': exportMode === 'qr' }">
        <aside v-if="exportMode === 'flyer'" class="event-export-controls">
          <div class="event-drag-guide">
            <svg viewBox="0 0 144 92" aria-hidden="true" fill="none">
              <rect
                x="12"
                y="6"
                width="72"
                height="80"
                rx="6"
                fill="white"
                stroke="currentColor"
                opacity=".4"
              />
              <path
                d="M24 21h42M24 29h30"
                stroke="currentColor"
                stroke-linecap="round"
                opacity=".35"
              />
              <rect
                x="25"
                y="48"
                width="24"
                height="24"
                rx="2"
                stroke="currentColor"
                stroke-dasharray="3 3"
                opacity=".4"
              />
              <path d="M53 61c31 0 27-26 43-26" stroke="currentColor" stroke-dasharray="3 4" />
              <rect
                x="95"
                y="22"
                width="32"
                height="32"
                rx="4"
                fill="white"
                stroke="currentColor"
              />
              <path
                d="M102 29h7v7h-7zM114 29h6v7h-6zM102 41h7v6h-7zM114 41h3v3h4v4h-7z"
                fill="currentColor"
              />
              <path d="m126 58 8 8-5 1-2 5-5-14z" fill="currentColor" />
            </svg>
            <strong>Hold. Drag. Place.</strong>
            <p id="event-qr-help">
              Hold the QR code and drag it anywhere on your flyer. Keep your headings and event
              details clear.
            </p>
          </div>
          <label class="event-size-control" for="event-qr-size">
            <span
              >QR code size
              <output for="event-qr-size">{{ Math.round(qrSize * 100) }}%</output></span
            >
            <input
              id="event-qr-size"
              v-model.number="qrSize"
              type="range"
              min="0.1"
              max="0.4"
              step="0.01"
              :disabled="posterExporting || dragging"
            />
            <small><span>Smaller</span><span>Larger</span></small>
          </label>
          <p id="event-qr-keyboard-help" class="event-keyboard-help">
            You can also select the QR code and use your arrow keys. Hold Shift to move it further.
          </p>
        </aside>
        <div class="event-export-stage">
          <div v-if="exportMode === 'qr'" class="event-qr-only-preview">
            <QrcodeVue :value="url" :size="280" level="M" render-as="svg" :margin="4" />
            <p>Scan to open your event page.</p>
          </div>
          <div
            v-else-if="flyerImage"
            ref="preview"
            class="event-export-preview"
            :style="{ maxWidth: `min(560px, calc(50dvh * ${layout.width / layout.height}))` }"
          >
            <img
              :src="flyerImage.src"
              :width="layout.width"
              :height="layout.height"
              :alt="`${title} flyer`"
              draggable="false"
            />
            <button
              type="button"
              class="event-qr-move"
              :class="{ dragging }"
              :style="positionStyle"
              :disabled="posterExporting"
              aria-label="Move QR code"
              aria-describedby="event-qr-help event-qr-keyboard-help"
              @pointerdown="startDrag"
              @pointermove="moveDrag"
              @pointerup="finishDrag"
              @pointercancel="finishDrag"
              @lostpointercapture="finishDrag"
              @keydown="moveWithKeys"
            >
              <QrcodeVue :value="url" :size="256" level="M" render-as="svg" :margin="4" />
            </button>
          </div>
          <p v-else-if="posterLoading" role="status">Opening your flyer...</p>
        </div>
      </div>
      <div ref="qr" hidden>
        <QrcodeVue
          :value="url"
          :size="exportMode === 'qr' ? 1200 : qrBitmapSize"
          level="M"
          render-as="svg"
          :margin="4"
        />
      </div>
      <canvas ref="canvas" hidden />
      <span class="event-position-label" role="status">{{ positionStatus }}</span>
      <p v-if="posterMessage" class="event-export-message" role="status">{{ posterMessage }}</p>
      <button
        v-if="exportMode === 'flyer' && !posterLoading && !flyerImage"
        class="ep-secondary"
        @click="renderPoster"
      >
        Try again
      </button>
      <footer class="event-export-footer">
        <p>
          {{
            exportMode === 'qr'
              ? 'High-quality PNG · 1,200 × 1,200 pixels'
              : layout
                ? `PNG · ${layout.width} × ${layout.height} pixels · Original flyer size`
                : 'Your flyer keeps its original size.'
          }}
        </p>
        <div class="event-export-actions">
          <button
            class="ep-secondary"
            :disabled="posterExporting || !posterReady"
            @click="printPoster"
          >
            Print
          </button>
          <button
            class="ep-primary"
            :disabled="posterExporting || !posterReady || dragging"
            @click="savePoster"
            :aria-busy="posterExporting"
          >
            {{
              posterExporting
                ? 'Preparing image...'
                : exportMode === 'qr'
                  ? 'Save QR code'
                  : 'Save flyer with QR code'
            }}
          </button>
        </div>
      </footer>
    </div>
  </dialog>
</template>
<style scoped>
.event-copy-row {
  display: flex;
  gap: var(--ds-space-8);
  margin-block: var(--ds-space-16);
}
.event-copy-row input {
  flex: 1;
  min-width: 0;
}
.event-social-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--ds-space-12);
}
.event-social-grid svg {
  width: 18px;
  height: 18px;
}
.event-poster-editor.ep-dialog {
  width: min(960px, 94vw);
  max-height: 92dvh;
}
.event-poster-editor .ep-dialog-content {
  padding: 32px;
}
.event-export-heading {
  padding-right: 36px;
}
.event-poster-editor .event-export-heading h2 {
  font-size: clamp(24px, 3vw, 30px);
  line-height: 1.2;
  margin: 0 0 12px;
}
.event-export-heading p {
  margin: 0;
}
.event-export-options {
  border: 0;
  padding: 0;
  margin: 24px 0;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.event-export-options legend {
  font-size: var(--ds-size-small);
  font-weight: 600;
  margin-bottom: 12px;
}
.event-poster-editor .event-export-options .event-export-choice {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px;
  margin: 0;
  border: 1px solid var(--ds-color-border);
  border-radius: var(--ds-radius-card);
  cursor: pointer;
  text-align: left;
}
.event-export-choice:has(input:checked) {
  border-color: var(--ds-color-brand) !important;
  background: color-mix(in srgb, var(--ds-color-brand) 4%, white);
}
.event-export-choice:has(input:focus-visible) {
  outline: 2px solid var(--ds-color-brand);
  outline-offset: 3px;
}
.event-export-choice strong {
  display: block;
  font-size: var(--ds-size-body);
}
.event-export-choice small {
  display: block;
  font-size: var(--ds-size-small);
  font-weight: 400;
  margin-top: 4px;
  color: var(--ds-color-text-secondary);
}
.event-poster-editor .event-export-options input[type='radio'] {
  position: absolute;
  opacity: 0;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: 0;
}
.event-choice-check {
  margin-left: auto;
  color: var(--ds-color-brand);
  visibility: hidden;
}
.event-export-choice:has(input:checked) .event-choice-check {
  visibility: visible;
}
.event-choice-art {
  display: grid;
  place-items: center;
  flex: none;
  width: 54px;
  height: 62px;
  border-radius: 4px;
  background: white;
  overflow: hidden;
}
.event-choice-art :deep(svg) {
  width: 48px;
  height: 48px;
}
.event-choice-flyer {
  position: relative;
  background: var(--ds-color-surface-subtle);
}
.event-choice-flyer img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.event-choice-flyer :deep(svg) {
  width: 25px;
  height: 25px;
  position: absolute;
  right: 4px;
  bottom: 4px;
}
.event-export-workspace {
  display: grid;
  grid-template-columns: 210px minmax(0, 1fr);
  gap: 24px;
  align-items: start;
}
.event-export-workspace.is-qr-only {
  grid-template-columns: 1fr;
}
.event-export-controls {
  display: grid;
  gap: 24px;
}
.event-drag-guide {
  padding: 16px;
  border: 1px solid var(--ds-color-border);
  border-radius: var(--ds-radius-card);
  background: var(--ds-color-surface-subtle);
}
.event-drag-guide svg {
  display: block;
  width: 144px;
  max-width: 100%;
  height: 92px;
  margin: 0 auto 12px;
  color: var(--ds-color-brand);
}
.event-drag-guide strong {
  font-size: var(--ds-size-body);
}
.event-drag-guide p,
.event-keyboard-help {
  font-size: var(--ds-size-small);
  color: var(--ds-color-text-secondary);
  margin: 8px 0 0;
}
.event-size-control > span {
  display: flex;
  justify-content: space-between;
  gap: 12px;
}
.event-poster-editor .event-size-control input[type='range'] {
  width: 100%;
  min-height: 32px;
  height: 32px;
  padding: 0;
  margin: 8px 0 0;
  border: 0;
  accent-color: var(--ds-color-brand);
  box-shadow: none;
  cursor: pointer;
}
.event-size-control small {
  display: flex;
  justify-content: space-between;
  color: var(--ds-color-text-secondary);
  font-weight: 400;
}
.event-export-stage {
  min-width: 0;
  min-height: 240px;
  padding: 20px;
  border: 1px solid var(--ds-color-border);
  border-radius: var(--ds-radius-card);
  background: var(--ds-color-surface-subtle);
  display: grid;
  place-items: center;
}
.event-export-preview {
  position: relative;
  width: 100%;
  max-width: 560px;
  line-height: 0;
}
.event-export-preview > img {
  display: block;
  width: 100%;
  height: auto;
  user-select: none;
}
.event-qr-only-preview {
  display: grid;
  justify-items: center;
  gap: 12px;
  padding: 12px;
}
.event-qr-only-preview > :deep(svg) {
  display: block;
  width: min(280px, 100%);
  height: auto;
  background: white;
}
.event-qr-only-preview p {
  margin: 0;
  font-size: var(--ds-size-small);
}
.event-poster-editor .event-qr-move {
  position: absolute;
  display: block;
  min-height: 0;
  min-width: 0;
  padding: 0;
  margin: 0;
  border: 0;
  border-radius: 0;
  background: white;
  cursor: grab;
  touch-action: none;
  user-select: none;
  box-shadow:
    0 0 0 2px var(--ds-color-brand),
    0 0 0 4px white;
  transition: none;
  transform: none;
}
.event-qr-move.dragging {
  cursor: grabbing;
}
.event-qr-move:focus-visible {
  outline: 3px solid var(--ds-color-brand);
  outline-offset: 5px;
}
.event-qr-move > :deep(svg) {
  display: block;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
.event-export-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-top: 24px;
  padding-top: 20px;
  border-top: 1px solid var(--ds-color-border);
}
.event-export-footer > p {
  margin: 0;
  font-size: var(--ds-size-small);
  color: var(--ds-color-text-secondary);
}
.event-export-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  flex: none;
}
.event-export-message {
  margin-top: 16px;
  font-size: var(--ds-size-small);
}
.event-position-label {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
@media (max-width: 680px) {
  .event-poster-editor .ep-dialog-content {
    padding: 24px 20px;
  }
  .event-export-options {
    grid-template-columns: 1fr;
  }
  .event-export-workspace {
    grid-template-columns: 1fr;
    gap: 16px;
  }
  .event-drag-guide {
    display: grid;
    grid-template-columns: 80px 1fr;
    gap: 0 12px;
    align-items: center;
  }
  .event-drag-guide svg {
    grid-row: span 2;
    width: 80px;
    height: 64px;
    margin: 0;
  }
  .event-drag-guide p {
    margin-top: 4px;
  }
  .event-export-controls {
    gap: 16px;
  }
  .event-keyboard-help {
    display: none;
  }
  .event-export-stage {
    padding: 12px;
  }
  .event-export-footer {
    align-items: stretch;
    flex-direction: column;
  }
  .event-export-actions > button {
    flex: 1;
  }
}
</style>
