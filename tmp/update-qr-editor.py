from pathlib import Path
p=Path('src/components/EventSharing.vue')
s=p.read_text(encoding='utf-8')
s=s.replace("import { nextTick, ref, shallowRef } from 'vue'", "import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue'")
s=s.replace('drawQrExport, qrFlyerLayout, qrPositions', 'drawQrExport, qrFlyerLayout, dragQrPosition')
start=s.index("const exportMode = ref('flyer')")
end=s.index('defineExpose({ openShare })',start)
s=s[:start]+'''const exportMode = ref('qr')
const qrPosition = ref({ x: 0.96, y: 0.96 })
const qrSize = ref(0.22)
const flyerImage = shallowRef(null)
const preview = ref(null)
const posterLoading = ref(false)
const posterExporting = ref(false)
const posterMessage = ref('')
const positionStatus = ref('')
const dragging = ref(false)
const layout = computed(() => flyerImage.value ? qrFlyerLayout(
  flyerImage.value.naturalWidth, flyerImage.value.naturalHeight, qrPosition.value, qrSize.value,
) : null)
const qrBitmapSize = computed(() => Math.max(1200, layout.value?.qrSize || 0))
const posterReady = computed(() => !posterLoading.value && (exportMode.value === 'qr' || Boolean(flyerImage.value)))
const positionStyle = computed(() => layout.value ? {
  left: `${layout.value.x / layout.value.width * 100}%`,
  top: `${layout.value.y / layout.value.height * 100}%`,
  width: `${layout.value.qrSize / layout.value.width * 100}%`,
  height: `${layout.value.qrSize / layout.value.height * 100}%`,
} : {})
let posterRequest = 0
let drag = null
async function renderPoster() {
  const request = ++posterRequest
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
      posterMessage.value = "We couldn't open this flyer. Try again, or save the QR code on its own. Flyers can be up to 8,192 pixels per side and 32 megapixels."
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
}
watch(() => [props.eventId, props.cover, props.url], () => {
  posterRequest++
  flyerImage.value = null
  qrPosition.value = { x: 0.96, y: 0.96 }
  if (poster.value?.open) void renderPoster()
})
onBeforeUnmount(() => { posterRequest++ })
function startDrag(event) {
  if (posterExporting.value || event.button !== 0 || !layout.value) return
  event.preventDefault()
  event.currentTarget.focus({ preventScroll: true })
  const bounds = preview.value.getBoundingClientRect()
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY, position: { ...qrPosition.value }, bounds }
  event.currentTarget.setPointerCapture(event.pointerId)
  dragging.value = true
}
function moveDrag(event) {
  if (!drag || event.pointerId !== drag.id) return
  qrPosition.value = dragQrPosition(drag.position, event.clientX - drag.x, event.clientY - drag.y,
    layout.value, drag.bounds.width, drag.bounds.height)
}
function announcePosition() {
  positionStatus.value = `QR code placed ${Math.round(qrPosition.value.x * 100)}% across and ${Math.round(qrPosition.value.y * 100)}% down the available space.`
}
function finishDrag(event) {
  if (!drag || event.pointerId !== drag.id) return
  if (event.type === 'pointercancel') qrPosition.value = drag.position
  drag = null
  dragging.value = false
  if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
  announcePosition()
}
function moveWithKeys(event) {
  const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
  if (!directions[event.key] || posterExporting.value) return
  event.preventDefault()
  const [x, y] = directions[event.key]
  const step = event.shiftKey ? 0.1 : 0.01
  qrPosition.value = { x: Math.max(0, Math.min(1, qrPosition.value.x + x * step)), y: Math.max(0, Math.min(1, qrPosition.value.y + y * step)) }
  announcePosition()
}
async function exportBlob() {
  await nextTick()
  drawQrExport(canvas.value, qr.value.querySelector('canvas'), flyerImage.value, {
    mode: exportMode.value, position: qrPosition.value, size: qrSize.value,
  })
  return new Promise((resolve, reject) => canvas.value.toBlob(
    blob => blob ? resolve(blob) : reject(new Error('Image export failed')), 'image/png',
  ))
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
    style.textContent = '@page { margin: 10mm; } body { margin: 0; text-align: center; } img { max-width: 100%; max-height: 95vh; object-fit: contain; }'
    printWindow.document.head.append(style)
    const image = printWindow.document.createElement('img')
    image.alt = props.title
    image.onload = () => {
      URL.revokeObjectURL(objectUrl)
      printWindow.focus()
      printWindow.print()
    }
    image.onerror = () => URL.revokeObjectURL(objectUrl)
    image.src = objectUrl
    printWindow.document.body.append(image)
  } catch {
    printWindow.close()
    posterMessage.value = "We couldn't prepare the image for printing. Try again, or save the QR code on its own."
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

'''+s[end:]
p.write_text(s,encoding='utf-8')
