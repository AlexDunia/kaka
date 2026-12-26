// Keep the next picker visible when focus advances through an inline schedule.
export function focusScheduleOption(option, panel) {
  option?.focus({ preventScroll: true })
  if (!panel) return
  const page = panel.closest('.create-event-page')
  const headerBottom = page?.querySelector('.ce-header')?.getBoundingClientRect().bottom || 0
  const bounds = panel.getBoundingClientRect()
  const toolbar = page?.querySelector('.preview-toolbar')?.getBoundingClientRect()
  const toolbarOverlaps =
    toolbar &&
    toolbar.top <= headerBottom + 1 &&
    toolbar.right > bounds.left &&
    toolbar.left < bounds.right
  const top = Math.max(headerBottom, toolbarOverlaps ? toolbar.bottom : 0) + 16
  if (bounds.top >= top && bounds.bottom <= window.innerHeight - 16) return
  panel.style.scrollMarginTop = `${top}px`
  panel.style.scrollMarginBottom = '16px'
  panel.scrollIntoView({
    block: bounds.top < top ? 'start' : 'nearest',
    behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      ? 'instant'
      : 'smooth',
  })
}
