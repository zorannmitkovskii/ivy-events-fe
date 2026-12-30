import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useEventCategories } from '@/composables/usePublicCatalog'
import { categoryOfSlug, categorySlug } from '@/utils/designSeo'

/** `?view=all`: the comparison shows every feature, not only the differences. */
export const ALL_FEATURES = 'all'

/** Which prices are looked at: the address (?category=birthday), else the first open category. */
export function usePackageCategory() {
  const route = useRoute()
  const router = useRouter()
  const { categories, load } = useEventCategories()

  const open = computed(() => {
    const cards = categories.value.filter((card) => card.available && card.category !== 'GALLERY').map((card) => card.category)
    return cards.length ? cards : ['WEDDING']
  })
  const category = computed(() => {
    const wanted = categoryOfSlug(route.query.category)
    // Before the list of categories is read the address is taken at its word.
    if (wanted === 'GALLERY' || open.value.includes(wanted) || (wanted && !categories.value.length)) return wanted
    return open.value[0]
  })
  /** @param hash the section to go to; without one the page stays where it is */
  function choose(value, hash) {
    return router.replace({ params: route.params, query: { ...route.query, category: categorySlug(value) }, ...(hash && { hash }) })
  }

  /** Kept in the address, so a reload, a copied link and Back show the same comparison. */
  const allFeatures = computed(() => route.query.view === ALL_FEATURES)
  function showAllFeatures(all) {
    const { view: _view, ...query } = route.query
    return router.replace({
      params: route.params, query: all ? { ...query, view: ALL_FEATURES } : query, hash: route.hash, state: { keepPlace: true },
    })
  }
  return { open, category, choose, load, allFeatures, showAllFeatures }
}
