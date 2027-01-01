import { nextTick } from 'vue'

/**
 * After a decision: on to the next request (AUI-04). It is the request itself
 * that gets the focus, never its button, so Enter pressed once more decides nothing.
 *
 * @param all what can be read next, asked after the list was drawn again
 * @param at  where the decided one stood
 * @param otherwise what to go to when the list is empty
 */
export async function focusNext(all, at, otherwise) {
  await nextTick()
  const shown = all() ?? []
  const target = shown[Math.min(Math.max(at, 0), shown.length - 1)] ?? otherwise?.()
  if (!target) return
  target.setAttribute('tabindex', '-1')
  target.focus()
}
