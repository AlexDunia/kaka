<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = defineProps({ text: { type: String, required: true }, fit: Boolean })
const container = ref(null)
const figure = ref(null)
const parts = computed(() => {
  const match = props.text.match(/^(.*?)(\.\d{2})([^\d]*)$/)
  return match ? { main: match[1], fraction: match[2], suffix: match[3] } : { main: props.text }
})
let observer
let frame
let active = true
function measure() {
  frame = null
  if (!active || !props.fit || !container.value || !figure.value) return
  const available = container.value.clientWidth
  if (!available) return
  const base = Number.parseFloat(getComputedStyle(container.value).fontSize)
  figure.value.style.fontSize = `${base}px`
  const natural = figure.value.scrollWidth
  if (natural > available) figure.value.style.fontSize = `${base * (available / natural) * 0.99}px`
}
function schedule() {
  if (active && frame == null && props.fit) frame = requestAnimationFrame(measure)
}
watch(
  () => [props.text, props.fit],
  async () => {
    await nextTick()
    schedule()
  },
)
onMounted(() => {
  if (!props.fit || !container.value) return
  observer = new ResizeObserver(schedule)
  observer.observe(container.value)
  schedule()
  document.fonts?.ready.then(schedule)
})
onBeforeUnmount(() => {
  active = false
  observer?.disconnect()
  if (frame != null) cancelAnimationFrame(frame)
})
</script>

<template>
  <span ref="container" class="money-amount" :class="{ 'money-amount--fit': fit }">
    <span class="money-amount-label">{{ text }}</span>
    <span ref="figure" class="money-amount-figure" aria-hidden="true"
      >{{ parts.main
      }}<span v-if="parts.fraction" class="money-amount-fraction">{{ parts.fraction }}</span
      >{{ parts.suffix }}</span
    >
  </span>
</template>

<style scoped>
.money-amount {
  display: inline-block;
  max-width: 100%;
  min-width: 0;
  font: inherit;
  letter-spacing: normal;
  font-variant-numeric: tabular-nums;
  vertical-align: baseline;
}
.money-amount--fit {
  display: block;
  width: 100%;
}
.money-amount-figure {
  display: inline-block;
  white-space: nowrap;
}
.money-amount-fraction {
  font-size: 0.65em;
  letter-spacing: 0;
}
.money-amount-label {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  user-select: none;
}
</style>
