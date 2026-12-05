import { onBeforeUnmount, onMounted } from 'vue'

// Pin the existing controls, preserving their state, focus and event handlers.
export function usePinnedWorkspaceTabs(root) {
  let header, spacer, resize, mutations, frame
  let pinned = false
  let height = 0

  function release() {
    header?.classList.remove('is-pinned-workspace-tabs')
    for (const name of [
      'top',
      'left',
      'width',
      '--pinned-tabs-background-left',
      '--pinned-tabs-background-width',
      '--pinned-tabs-cover-top',
    ]) {
      header?.style.removeProperty(name)
    }
    spacer?.remove()
    spacer = null
    header = null
    pinned = false
  }

  function update() {
    frame = null
    const host = root.value
    if (!host) return
    const next = [...host.querySelectorAll('.rh-promotion-header')].find(
      (candidate) =>
        candidate.getClientRects().length && candidate.querySelector('[role="tablist"]'),
    )
    if (next !== header) {
      release()
      header = next
    }
    if (!header) return
    const topbar = host.querySelector('.topbar')
    const content = host.querySelector('.main-inner.content')
    if (!topbar || !content) return
    const top = Math.max(0, topbar.getBoundingClientRect().bottom)
    const anchor = (spacer || header).getBoundingClientRect()
    if (anchor.top > top) {
      if (pinned) {
        const current = header
        release()
        header = current
      }
      return
    }
    if (!pinned) {
      height = anchor.height
      spacer = document.createElement('div')
      spacer.setAttribute('aria-hidden', 'true')
      spacer.style.height = `${height}px`
      header.before(spacer)
      header.classList.add('is-pinned-workspace-tabs')
      pinned = true
    }
    const rail = spacer.getBoundingClientRect()
    const bar = topbar.getBoundingClientRect()
    header.style.top = `${top}px`
    header.style.left = `${rail.left}px`
    header.style.width = `${rail.width}px`
    // Some workspace containers establish a fixed-position containing block.
    // Convert viewport coordinates to that block instead of adding its offset twice.
    const placed = header.getBoundingClientRect()
    header.style.left = `${rail.left - (placed.left - rail.left)}px`
    header.style.top = `${top - (placed.top - top)}px`
    // Cover the entire area above the tabs too: scroll/compositor frames must
    // never expose page content between the dynamic header and the tab strip.
    header.style.setProperty(
      '--pinned-tabs-cover-top',
      `${Math.max(0, header.getBoundingClientRect().top)}px`,
    )
    header.style.setProperty('--pinned-tabs-background-left', `${bar.left - rail.left}px`)
    header.style.setProperty('--pinned-tabs-background-width', `${bar.width}px`)
  }
  function schedule() {
    if (frame == null) frame = requestAnimationFrame(update)
  }
  onMounted(() => {
    if (!root.value) return
    window.addEventListener('scroll', schedule, { passive: true, capture: true })
    window.addEventListener('resize', schedule, { passive: true })
    resize = new ResizeObserver(schedule)
    resize.observe(root.value)
    const topbar = root.value.querySelector('.topbar')
    if (topbar) resize.observe(topbar)
    mutations = new MutationObserver(schedule)
    mutations.observe(root.value, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['hidden', 'data-rh-page'],
    })
    schedule()
  })
  onBeforeUnmount(() => {
    window.removeEventListener('scroll', schedule, true)
    window.removeEventListener('resize', schedule)
    resize?.disconnect()
    mutations?.disconnect()
    if (frame != null) cancelAnimationFrame(frame)
    release()
  })
}
