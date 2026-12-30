import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useCreateInvitationLink } from '@/composables/useCreateInvitationLink'
import { categoryOfSlug } from '@/utils/designSeo'

/**
 * What the phone's fixed bar offers: the next step for what the page is about.
 * A gallery is not an invitation, so its pages lead to the galleries; a list of
 * designs leads to the designs (IVY-R30-01, IVY-R30-04).
 *
 * `beside`: the part of the page with the same choice on it. While it is on the
 * screen the bar would only cover it, so it waits.
 */
export function useStickyAction() {
  const route = useRoute()
  const createTo = useCreateInvitationLink()

  const action = computed(() => {
    const galleries = (hash) => ({ name: 'packages', params: { lang: route.params?.lang || 'mk' }, query: { category: 'gallery' }, hash })
    if (route.name === 'qrGallery') return { label: 'qrGallery.pick', to: galleries('#plans') }
    if (route.name === 'packages' && categoryOfSlug(route.query?.category) === 'GALLERY') {
      return { label: 'packages.compare.titleGallery', to: galleries('#compare'), beside: '.packages' }
    }
    if (route.name === 'designsCategory' && createTo.value.hash) {
      return { label: 'home.hero.choose', to: createTo.value, beside: '#designs' }
    }
    return { label: 'header.actions.createInvitation', to: createTo.value }
  })

  const waiting = ref(false)
  let observer = null
  function watchPart() {
    observer?.disconnect()
    observer = null
    const part = action.value.beside && document.querySelector(action.value.beside)
    waiting.value = !!part && typeof IntersectionObserver === 'function'
    if (!waiting.value) return
    observer = new IntersectionObserver(([entry]) => { waiting.value = entry.isIntersecting })
    observer.observe(part)
  }
  onMounted(watchPart)
  watch(() => action.value.beside, watchPart, { flush: 'post' })
  onBeforeUnmount(() => observer?.disconnect())

  return { action, waiting }
}
