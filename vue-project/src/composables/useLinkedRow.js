import { computed, nextTick, watch } from 'vue'
import { useRoute } from 'vue-router'

/**
 * One record on a page that a link points at: `/agency/pipeline?lead=…` (AG-45).
 *
 * <p>The page draws all of them, so the one asked for is brought into sight,
 * given the focus and marked. A record no longer there leaves the page as it is.
 *
 * @param key   the query parameter holding the record's id
 * @param ready whether the page has drawn its records
 * @returns {{ linked, marks }} `v-bind="marks(record.id)"` goes on every row
 */
export function useLinkedRow(key, ready) {
  const route = useRoute()
  const linked = computed(() => (typeof route?.query?.[key] === 'string' ? route.query[key] : ''))

  watch([linked, ready], async ([id, drawn]) => {
    if (!id || !drawn) return
    await nextTick()
    const row = [...document.querySelectorAll('[data-row]')].find((element) => element.dataset.row === id)
    row?.scrollIntoView?.({ block: 'center' })
    row?.focus({ preventScroll: true })
  }, { immediate: true })

  const marks = (id) => ({ 'data-row': id, tabindex: linked.value === id ? -1 : undefined, class: { 'linked-row': linked.value === id } })

  return { linked, marks }
}
