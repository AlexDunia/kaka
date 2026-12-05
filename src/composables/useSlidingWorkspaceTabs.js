import { onBeforeUnmount, onMounted } from 'vue'

// One moving underline for each workspace tablist, including routed tabs.
export function useSlidingWorkspaceTabs(root) {
  let mutations
  let resize
  let frame
  const lists = new Set()

  function update() {
    frame = null
    const host = root.value
    if (!host) return
    for (const list of lists) {
      if (!host.contains(list)) {
        resize.unobserve(list)
        lists.delete(list)
      }
    }
    for (const list of host.querySelectorAll('[role="tablist"]')) {
      const tab = list.querySelector('[role="tab"][aria-selected="true"]:not([hidden])')
      if (!tab || !list.getClientRects().length) continue
      const bounds = list.getBoundingClientRect()
      const selected = tab.getBoundingClientRect()
      list.style.setProperty(
        '--workspace-tab-left',
        `${selected.left - bounds.left + list.scrollLeft - list.clientLeft}px`,
      )
      list.style.setProperty('--workspace-tab-width', `${selected.width}px`)
      if (!lists.has(list)) {
        lists.add(list)
        resize.observe(list)
        // Establish the first position before enabling transitions.
        list.classList.add('has-sliding-underline')
      }
    }
  }
  function schedule() {
    if (frame == null) frame = requestAnimationFrame(update)
  }
  function replaySelectedEmoji(event) {
    const tab = event.target.closest?.('[role="tab"][aria-selected="true"]')
    const emoji = tab?.querySelector('.rh-promotion-tab-motion')
    emoji?.getAnimations().forEach((animation) => {
      animation.currentTime = 0
    })
  }
  onMounted(() => {
    if (!root.value) return
    root.value.addEventListener('click', replaySelectedEmoji, true)
    resize = new ResizeObserver(schedule)
    mutations = new MutationObserver(schedule)
    mutations.observe(root.value, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['aria-selected', 'hidden'],
    })
    schedule()
  })
  onBeforeUnmount(() => {
    root.value?.removeEventListener('click', replaySelectedEmoji, true)
    mutations?.disconnect()
    resize?.disconnect()
    if (frame != null) cancelAnimationFrame(frame)
    lists.clear()
  })
}
