import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

// Keep one outline between the currently expanded date and time controls.
export function useSchedulePickerOutline(root, activeControl) {
  const bounds = ref(null)
  let desktop, reducedMotion, observer, target, frame

  const outlineStyle = computed(() => {
    if (!bounds.value) return null
    const { x, y, width, height, animate } = bounds.value
    return {
      width: `${width}px`,
      height: `${height}px`,
      transform: `translate3d(${x}px, ${y}px, 0)`,
      transitionDuration: animate ? 'var(--ds-motion-popup-enter)' : '0ms',
    }
  })

  function update(animate = false) {
    const host = root.value
    const next =
      activeControl.value &&
      host?.querySelector(
        '.schedule-date-button[aria-expanded="true"]:not(:disabled), .schedule-time-field[aria-expanded="true"]:not(:disabled)',
      )
    if (!desktop?.matches || reducedMotion?.matches || !next || !next.getClientRects().length) {
      bounds.value = null
      if (target) observer?.unobserve(target)
      target = null
      return
    }
    const container = host.getBoundingClientRect()
    const control = next.getBoundingClientRect()
    const pixels = (value) => Math.round(value * 100) / 100
    const nextBounds = {
      x: pixels(control.left - container.left + host.scrollLeft - host.clientLeft),
      y: pixels(control.top - container.top + host.scrollTop - host.clientTop),
      width: pixels(control.width),
      height: pixels(control.height),
    }
    const changed = target !== next
    if (changed) {
      if (target) observer?.unobserve(target)
      target = next
      observer?.observe(target)
    }
    if (Object.entries(nextBounds).some(([key, value]) => bounds.value?.[key] !== value)) {
      bounds.value = { ...nextBounds, animate: animate && changed && Boolean(bounds.value) }
    }
  }

  function scheduleUpdate() {
    if (frame != null) return
    frame = requestAnimationFrame(() => {
      frame = null
      update()
    })
  }

  watch(activeControl, () => update(true), { flush: 'post' })
  onMounted(() => {
    desktop = window.matchMedia('(min-width: 1025px)')
    reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    desktop.addEventListener('change', scheduleUpdate)
    reducedMotion.addEventListener('change', scheduleUpdate)
    observer = new ResizeObserver(scheduleUpdate)
    if (root.value) observer.observe(root.value)
    update()
  })
  onBeforeUnmount(() => {
    observer?.disconnect()
    desktop?.removeEventListener('change', scheduleUpdate)
    reducedMotion?.removeEventListener('change', scheduleUpdate)
    if (frame != null) cancelAnimationFrame(frame)
  })
  return outlineStyle
}
