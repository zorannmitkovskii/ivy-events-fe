import { computed, onMounted, ref, watch } from 'vue'

const PER_PAGE = 10

/**
 * An admin list that is loaded whole, then filtered and paged here.
 *
 * <p>Tells "nothing yet", "nothing for these filters" and "could not be loaded"
 * apart (AdminListNothing draws them): a failed load used to look like an empty
 * list (AD-19).
 *
 * @param load gives the rows
 * @param filters `{ name: ref('') }`, blank when not chosen
 * @param matches whether a row fits the filters
 */
export function useAdminList(load, filters, matches) {
  const rows = ref([])
  const loading = ref(true)
  const failed = ref(false)

  async function reload() {
    loading.value = true
    try {
      const data = await load()
      rows.value = Array.isArray(data) ? data : []
      failed.value = false
    } catch (error) {
      console.error('Failed to load the list:', error)
      rows.value = []
      failed.value = true
    } finally {
      loading.value = false
    }
  }
  onMounted(reload)

  const chosen = Object.values(filters)
  const hasFilters = computed(() => chosen.some((filter) => filter.value))
  function clearFilters() {
    for (const filter of chosen) filter.value = ''
  }

  const filtered = computed(() => rows.value.filter(matches))
  const totalPages = computed(() => Math.max(1, Math.ceil(filtered.value.length / PER_PAGE)))
  const wanted = ref(1)
  watch(chosen, () => { wanted.value = 1 })
  /** Never past the last page: a row that no longer fits the filter may have been the last one on it. */
  const page = computed({ get: () => Math.min(wanted.value, totalPages.value), set: (next) => { wanted.value = next } })
  const paginated = computed(() => filtered.value.slice((page.value - 1) * PER_PAGE, page.value * PER_PAGE))
  const startIndex = computed(() => (filtered.value.length ? (page.value - 1) * PER_PAGE + 1 : 0))
  const endIndex = computed(() => Math.min(page.value * PER_PAGE, filtered.value.length))

  return { rows, loading, failed, reload, hasFilters, clearFilters, filtered, page, totalPages, paginated, startIndex, endIndex }
}

/** Whether any of the texts has what was typed. */
export function hasText(typed, ...texts) {
  const needle = String(typed || '').trim().toLowerCase()
  return !needle || texts.some((text) => String(text || '').toLowerCase().includes(needle))
}
