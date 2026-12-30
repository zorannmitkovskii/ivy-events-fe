import { onBeforeUnmount, onMounted, watch } from 'vue'

/**
 * On a phone a row of tabs slides sideways: the chosen one is brought to its
 * middle. Only the row moves, never the page.
 *
 * @param bar a ref to the row
 * @param selector the chosen tab in it
 * @param sources what changes which tab is chosen, or which tabs there are
 */
export function useChosenInSight(bar, selector, sources) {
  function show() {
    const row = bar.value
    const chosen = row?.querySelector(selector)
    if (chosen) row.scrollLeft = chosen.offsetLeft - row.offsetLeft - (row.clientWidth - chosen.offsetWidth) / 2
  }
  watch(sources, show, { flush: 'post' })

  let observer = null
  onMounted(() => {
    show()
    // Another width, and the site's own letters arriving, move the tabs.
    if (typeof ResizeObserver === 'function' && bar.value) {
      observer = new ResizeObserver(show)
      observer.observe(bar.value)
    }
    document.fonts?.ready?.then(show)
  })
  onBeforeUnmount(() => observer?.disconnect())
}
