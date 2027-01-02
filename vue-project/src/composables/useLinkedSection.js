import { nextTick, onBeforeUnmount, watch } from 'vue'
import { useRoute } from 'vue-router'

/** How long what loads above the section may still push it down. */
const SETTLE_MS = 2500
/** From here on the reader is moving the page, and it is no longer ours to move. */
export const TAKEN_OVER = ['wheel', 'touchstart', 'keydown', 'pointerdown']

/**
 * Lands on a place and stays on it while the page around it still changes its
 * height, until it is quiet or the reader moves the page.
 *
 * @param land puts the page where it belongs; called again with every change
 * @param parts the elements whose height can push the place about
 * @param until what is still being read; the quiet time counts from its end
 * @returns {() => void} lets go
 */
export function holdPlace(land, parts, until = Promise.resolve()) {
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(land) : null
  let timer = null
  let held = true
  const stop = () => {
    held = false
    clearTimeout(timer)
    observer?.disconnect()
    window.removeEventListener('scrollend', land)
    TAKEN_OVER.forEach((event) => window.removeEventListener(event, stop))
  }
  TAKEN_OVER.forEach((event) => window.addEventListener(event, stop, { passive: true }))
  // A smooth way somewhere else that was still going on when we landed.
  window.addEventListener('scrollend', land)
  until.finally(() => { if (held) timer = setTimeout(stop, SETTLE_MS) })
  land()
  for (const part of parts) observer?.observe(part)
  return stop
}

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
    // The parts beside it, not the page: the page can keep its height while one grows and another shrinks.
    stop = holdPlace(land, document.getElementById(id)?.parentElement?.children ?? [])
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
