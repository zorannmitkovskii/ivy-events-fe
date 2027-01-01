import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { SITE_TEXTS, pickTexts } from '../../vite/guestTexts.js'
import { PUBLIC_TEXTS } from '../../scripts/prerender-pages.mjs'
import router, { SITE_PAGES } from '@/router/router'
import mk from '@/i18n/locales/mk.json'

/**
 * WEB-02: a visitor on a phone waited for the texts of the admin, agency and
 * vendor panels before seeing the home page. Here every file a public page can
 * bring in is read, and each text it names has to be in the part it downloads.
 */
const SRC = path.resolve('src')
const fileOf = (from, name) => {
  const base = name.startsWith('@/') ? path.join(SRC, name.slice(2)) : name.startsWith('.') ? path.resolve(path.dirname(from), name) : null
  return base && ['', '.js', '.vue', '/index.js'].map((end) => base + end).find((file) => fs.existsSync(file) && fs.statSync(file).isFile())
}
const site = router.getRoutes().filter(({ name }) => SITE_PAGES.has(name))

/** Every source file reachable from the pages, as text by its name. The router leads to all pages, so it is not followed. */
function reachable() {
  const pages = site.map(({ name, components }) => String(components.default).match(/pages\/[\w/-]+\.vue/)?.[0] ?? expect.fail(name))
  const found = new Map()
  const queue = [path.join(SRC, 'App.vue'), ...new Set(pages)].map((file) => (path.isAbsolute(file) ? file : path.join(SRC, file)))
  while (queue.length) {
    const file = queue.pop()
    if (found.has(file) || !/\.(js|vue)$/.test(file) || /router[\\/]router\.js$|animated[\\/]catalog\.js$/.test(file)) continue
    const text = fs.readFileSync(file, 'utf8')
    found.set(file, text)
    for (const [, name] of text.matchAll(/(?:from\s*|import\s*\(?\s*)['"]([^'"]+)['"]/g)) {
      const next = fileOf(file, name)
      if (next) queue.push(next)
    }
  }
  return found
}

describe('the texts of a public page', () => {
  it('name no group that is left out', () => {
    const files = reachable()
    expect(files.size).toBeGreaterThan(100)
    const whole = new Set(SITE_TEXTS.filter((key) => !key.includes('.')))
    const missing = []
    for (const [file, text] of files) {
      for (const [, group, key] of text.matchAll(/['"`]([A-Za-z]\w*)\.([A-Za-z]\w*)/g)) {
        if (mk[group]?.[key] === undefined || whole.has(group) || SITE_TEXTS.includes(`${group}.${key}`)) continue
        missing.push(`${group}.${key} in ${path.relative(SRC, file)}`)
      }
    }
    expect(missing).toEqual([])
  })
  it('exist, and are less than half of the file', () => {
    const picked = pickTexts(mk, SITE_TEXTS)
    for (const key of SITE_TEXTS) expect(key.split('.').reduce((at, part) => at?.[part], picked), key).toBeDefined()
    expect(JSON.stringify(picked).length).toBeLessThan(JSON.stringify(mk).length / 2)
  })
  it('are asked for first by the same pages in the built HTML', () => {
    expect(new Set(site.map(({ path: at }) => at.split('/')[2]))).toEqual(PUBLIC_TEXTS)
  })
})
