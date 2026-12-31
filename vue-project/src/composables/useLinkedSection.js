import { nextTick, onBeforeUnmount, watch } from 'vue'
import { useRoute } from 'vue-router'

/** How long what loads above the section may still push it down. */
const SETTLE_MS = 2500
/** From here on the reader is moving the page, and it is no longer ours to move. */
export const TAKEN_OVER = ['wheel', 'touchstart', 'keydown', 'pointerdown']

/**
 * Brings a section the address names (`#compare`) under the header when the page
 * is opened on it: the router looks for it before the prices, and with them the
 * section, are there. It is held in place while the parts above it still load.
 *
 * @param id the section's id
 * @param ready a getter: whether the section is on the page
 */
export function useLinkedSection(id, ready) {
  const route = useRoute()
  let stop = () => {}

  function hold() {
    stop()
    const land = () => document.getElementById(id)?.scrollIntoView?.({ block: 'start', behavior: 'instant' })
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(land) : null
    const timer = setTimeout(() => stop(), SETTLE_MS)
    stop = () => {
      clearTimeout(timer)
      observer?.disconnect()
      TAKEN_OVER.forEach((event) => window.removeEventListener(event, stop))
      stop = () => {}
    }
    TAKEN_OVER.forEach((event) => window.addEventListener(event, stop, { passive: true }))
    land()
    // The parts beside it, not the page: the page can keep its height while one grows and another shrinks.
    for (const part of document.getElementById(id)?.parentElement?.children ?? []) observer?.observe(part)
  }

  // Once for each time the page is opened; moving about on it is the router's.
  const unwatch = watch(ready, async (is) => {
    if (!is) return
    await nextTick()
    unwatch()
    if (route.hash === `#${id}`) hold()
  }, { immediate: true, flush: 'post' })
  onBeforeUnmount(() => stop())
}
