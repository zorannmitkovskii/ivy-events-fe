import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useEventCategories } from '@/composables/usePublicCatalog'
import { categoryOfSlug, categorySlug } from '@/utils/designSeo'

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
  function choose(value) {
    return router.replace({ params: route.params, query: { ...route.query, category: categorySlug(value) } })
  }
  return { open, category, choose, load }
}
