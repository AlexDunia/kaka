import { onBeforeUnmount, ref, watch } from 'vue'

// Keep fast responses from producing a distracting flash. Never delay the request.
export function useMinimumLoading(source, minimum = 450) {
  const visible = ref(false)
  let started = 0
  let timer
  watch(
    source,
    (pending) => {
      clearTimeout(timer)
      if (pending) {
        if (!visible.value) started = Date.now()
        visible.value = true
      } else {
        const remaining = Math.max(0, minimum - (Date.now() - started))
        timer = setTimeout(() => {
          visible.value = false
        }, remaining)
      }
    },
    { immediate: true, flush: 'sync' },
  )
  onBeforeUnmount(() => clearTimeout(timer))
  return visible
}
