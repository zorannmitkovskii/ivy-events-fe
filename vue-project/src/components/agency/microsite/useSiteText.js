import { computed, inject, provide, unref } from 'vue'
import { useI18n } from 'vue-i18n'

const SITE_LANGUAGE = Symbol('agency-site-language')

/** The editor's preview may be read in another language than the editor itself (AG-112). */
export function provideSiteLanguage(language) {
  provide(SITE_LANGUAGE, language)
}

/** The page's own words, in the language the page is shown in. */
export function useSiteText(language = inject(SITE_LANGUAGE, null)) {
  const { t: translate, locale: current } = useI18n()
  const locale = computed(() => unref(language) || current.value)
  const t = (key, values = {}) => translate(key, values, { locale: locale.value })
  return { t, locale }
}
