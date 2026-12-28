/**
 * Writes a real HTML file for every static public page at build time: the
 * landing page, the design catalogue and its category pages, each design's
 * demo, packages, FAQ and the rest (prerender-pages.mjs says why).
 *
 * <p>Needs no API: the copy is in the language files and the designs are in
 * the app's own catalogue. The FAQ page adds the questions an admin wrote when
 * the API answers, and is written without them when it does not.
 *
 * <p>Run after `vite build` and before the vendor and blog prerenders, which
 * write their own pages into the same folder.
 *
 * Usage:  node scripts/prerender-static.mjs [apiBase] [outDir]
 */
import { build } from 'esbuild'
import { readFile, mkdir } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { LANGUAGES, getJson, readTemplate, renderHtml, settings, writePage } from './prerender-shared.mjs'
import { pagesFor, withBody } from './prerender-pages.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const BASE_URL = (process.env.VITE_PUBLIC_BASE_URL || 'https://ivyevents.mk').replace(/\/$/, '')

const { apiBase, outDir } = settings()

/**
 * The designs and the category rules, from the app's own modules.
 *
 * Bundled rather than imported: they use the `@/` alias and each other, and a
 * second list of designs kept here by hand would be wrong the day a collection
 * is added.
 */
async function appData() {
  const outfile = resolve(root, 'node_modules/.cache/ivy-prerender/data.mjs')
  await mkdir(dirname(outfile), { recursive: true })
  await build({
    stdin: {
      contents: "export { DESIGN_PRESETS } from '@/config/designPresets/index.js'; export * from '@/utils/designSeo.js'",
      resolveDir: resolve(root, 'src'),
      loader: 'js',
    },
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile,
    alias: {
      '@': resolve(root, 'src'),
      // The whole catalogue: the site's own file is cut in parts by its build.
      '@/animated/designs.js': resolve(root, 'src/animated/designs.eager.js'),
    },
    logLevel: 'warning',
    define: { 'import.meta.env': '{}' },
  })
  const app = await import(`${pathToFileURL(outfile).href}?t=${Date.now()}`)
  const designs = Object.values(app.DESIGN_PRESETS)
    .map((preset) => ({ id: preset.id, name: preset.name, kind: app.designSeoKind(preset.id), category: preset.category || 'WEDDING' }))
    .filter((design) => design.id && design.name && design.kind)
  return { designs, categoryPages: app.CATEGORY_PAGES, categorySlug: app.categorySlug }
}

async function messages() {
  const all = {}
  for (const lang of LANGUAGES) {
    all[lang] = JSON.parse(await readFile(resolve(root, `src/i18n/locales/${lang}.json`), 'utf8'))
  }
  return all
}

/** The questions an admin added, per language; none when the API is not reachable. */
async function adminFaqs() {
  const byLang = {}
  if (!process.argv[2] && !process.env.PRERENDER_API_BASE) return byLang
  for (const lang of LANGUAGES) {
    const body = await getJson(`${apiBase}/public/faq?lang=${lang}`)
    const items = body?.data ?? body ?? []
    byLang[lang] = Array.isArray(items) ? items : []
  }
  return byLang
}

async function main() {
  const template = await readTemplate(outDir)
  const data = { ...(await appData()), extraFaqs: await adminFaqs() }
  const all = await messages()

  let written = 0
  for (const lang of LANGUAGES) {
    for (const page of pagesFor(lang, all, data, BASE_URL)) {
      const html = withBody(renderHtml(template, page.seo, { ogType: 'website' }), lang, page.body)
      await writePage(outDir, page.segments, html)
      written++
    }
  }
  console.log(`[prerender] wrote ${written} static page(s): ${data.designs.length} designs, ${data.categoryPages.length} categories, ${LANGUAGES.length} languages`)
}

main().catch((error) => {
  // A warning, not a failure: the app works without these files, and a deploy
  // should not stop because a page could not be written.
  console.warn(`[prerender] static pages skipped: ${error.message}`)
})
