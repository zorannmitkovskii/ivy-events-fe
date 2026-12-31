import { reactive } from 'vue'
import { contentService } from '@/services/content.service'
import { vendorDirectoryService } from '@/services/vendorDirectory.service'
import { vendorSurfacesService } from '@/services/vendorSurfaces.service'

/**
 * Whether there is anything behind the menu's "Professionals" and "Blog": an
 * empty directory or a blog with no post in this language gets no link. Asked
 * once per visit (once per language for the blog); no answer means no link.
 * `vendors` is null until the directory has answered. `directory` and `intake`
 * are the platform's two switches (VD-31): open unless the server says not.
 */
const has = reactive({ vendors: null, directory: true, intake: true, blog: {} })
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

/** Asked every time: who closes the directory must not wait for everybody's next visit. */
async function loadSurfaces() {
  try {
    const state = await vendorSurfacesService.state()
    has.directory = state?.directory !== false
    has.intake = state?.intake !== false
  } catch {
    /* no answer changes nothing */
  }
  return has
}

export function usePublicContent() {
  function load(lang) {
    askOnce('surfaces', () => loadSurfaces().then(() => []), () => {})
    askOnce('vendors', () => vendorDirectoryService.search({ size: 1 }), (any) => { has.vendors = any }, () => { has.vendors ??= false })
    askOnce(`blog.${lang}`, () => contentService.published({ locale: lang }), (any) => { has.blog[lang] = any })
  }
  return { has, load, loadSurfaces }
}
