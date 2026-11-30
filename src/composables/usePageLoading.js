import { computed, inject, nextTick, onBeforeUnmount, provide, ref, toValue, watch } from 'vue'
import { useMinimumLoading } from './useMinimumLoading'

const pageLoadingKey = Symbol('page-loading')

// Presentation only: requests, writes, and form state keep their existing lifetimes.
export function usePageLoading({ pending = false, key, initial = true } = {}) {
  const ancestor = inject(pageLoadingKey, ref(false))
  const entering = ref(false)
  const visible = useMinimumLoading(() => Boolean(toValue(pending) || entering.value))
  provide(
    pageLoadingKey,
    computed(() => ancestor.value || visible.value),
  )
  let sequence = 0
  let first = true
  watch(
    () => toValue(key),
    () => {
      const current = ++sequence
      const reveal = (!first || initial) && !ancestor.value
      first = false
      if (!reveal) return
      entering.value = true
      nextTick(() => {
        if (sequence === current) entering.value = false
      })
    },
    { immediate: true, flush: 'sync' },
  )
  onBeforeUnmount(() => {
    sequence++
  })
  return visible
}
