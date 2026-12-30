import { reactive } from 'vue'
import { contentService } from '@/services/content.service'
import { vendorDirectoryService } from '@/services/vendorDirectory.service'

/**
 * Whether there is anything behind the menu's "Professionals" and "Blog": an
 * empty directory or a blog with no post in this language gets no link. Asked
 * once per visit (once per language for the blog); no answer means no link.
 * `vendors` is null until the directory has answered.
 */
const has = reactive({ vendors: null, blog: {} })
const asked = new Set()

function askOnce(key, request, found, failed) {
  if (asked.has(key)) return
  asked.add(key)
  Promise.resolve().then(request).then((response) => {
    const data = response?.data ?? response
    const list = Array.isArray(data) ? data : data?.content ?? data?.items ?? []
    found(list.length > 0)
  }).catch(() => {
    asked.delete(key)
    failed?.()
  })
}

export function usePublicContent() {
  function load(lang) {
    askOnce('vendors', () => vendorDirectoryService.search({ size: 1 }), (any) => { has.vendors = any }, () => { has.vendors ??= false })
    askOnce(`blog.${lang}`, () => contentService.published({ locale: lang }), (any) => { has.blog[lang] = any })
  }
  return { has, load }
}
