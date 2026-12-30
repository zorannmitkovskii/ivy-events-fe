import { onBeforeUnmount, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { BASE_URL, canonicalPath } from '@/composables/useSeo'
import { removePageSchema, setPageSchema } from '@/composables/useDocumentSeo'

/**
 * Keeps a page's own questions or offers in the head while the page is open.
 *
 * @param make(url) the data, or null while it is not known yet: until then what
 *   the opened file was written with stays
 */
export function usePageSchema(key, make) {
  const route = useRoute()
  const { locale } = useI18n()
  // Leaving changes the route before the page is gone: its address is taken only while it is here.
  const name = route.name
  let written = null

  watch(() => {
    if (route.name !== name) return null
    const url = `${BASE_URL}${canonicalPath(route, locale.value)}`
    return { url, data: make(url) }
  }, (now) => {
    if (!now?.data) return
    setPageSchema(key, now.data, now.url)
    written = now.url
  }, { immediate: true })

  onBeforeUnmount(() => removePageSchema(key, written))
}
