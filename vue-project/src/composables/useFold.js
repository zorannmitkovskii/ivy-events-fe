import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { TAKEN_OVER } from '@/composables/useLinkedSection'

/**
 * A section folded away until it is asked for: by its own heading, by an address
 * that names it (`#compare`), or by a link to it, also when the address already
 * says so and the router would stay where it is.
 *
 * @returns {{ open: import('vue').Ref<boolean>, onToggle: (event: Event) => void }}
 */
export function useFold(id) {
  const route = useRoute()
  const open = ref(false)
  watch(() => route.hash, (hash) => { if (hash === `#${id}`) open.value = true }, { immediate: true })

  let stop = () => {}
  // A font that comes with what is opened can shorten the page during the way there.
  function settle() {
    const section = document.getElementById(id)
    if (!section) return
    const off = section.getBoundingClientRect().top - (parseFloat(getComputedStyle(section).scrollMarginTop) || 0)
    // Further off, the reader has gone elsewhere.
    if (Math.abs(off) > 1 && Math.abs(off) < 160) section.scrollIntoView({ block: 'start', behavior: 'instant' })
  }
  function onClick(event) {
    if (!event.target.closest?.(`a[href$="#${id}"]`)) return
    open.value = true
    stop()
    // The way there can be in two parts, and it is over once the reader moves the page.
    const timer = setTimeout(() => stop(), 3000)
    stop = () => {
      clearTimeout(timer)
      window.removeEventListener('scrollend', settle)
      TAKEN_OVER.forEach((each) => window.removeEventListener(each, stop))
      stop = () => {}
    }
    window.addEventListener('scrollend', settle)
    TAKEN_OVER.forEach((each) => window.addEventListener(each, stop, { passive: true }))
  }
  // Before the link's own handler, which scrolls to it.
  onMounted(() => document.addEventListener('click', onClick, true))
  onBeforeUnmount(() => {
    document.removeEventListener('click', onClick, true)
    stop()
  })

  return { open, onToggle: (event) => { open.value = event.target.open } }
}
