import fs from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { GUEST_TEXTS, SITE_TEXTS, pickTexts } from './guestTexts.js'

/**
 * What a guest opening an invitation downloads of three big files.
 *
 * The design catalogue (300 designs, four colourings each, named in three
 * languages) and the texts of the whole site were a third of what stood between
 * a guest on a phone and the closed invitation. They stay one generated file
 * and one file per language; these modules are cut out of them at build time:
 *
 *   virtual:designs            every design without its colourings
 *   virtual:design-looks       all colourings, and the openings' names
 *   virtual:design-look-files  design id -> loader of its colourings alone
 *   virtual:guest-texts/<lang> the texts an invitation shows (guestTexts.js)
 *   virtual:site-texts/<lang>  the texts of the public pages (guestTexts.js)
 */
const CATALOG = fileURLToPath(new URL('../src/animated/catalog.js', import.meta.url))
const texts = (lang) => fileURLToPath(new URL(`../src/i18n/locales/${lang}.json`, import.meta.url))
const PREFIX = '\0'
const OURS = /^virtual:(designs|design-looks|design-look-files|design-look\/[\w-]+|(guest|site)-texts\/(mk|en|sq))$/

export function guestParts() {
  let catalog = null
  const readCatalog = () => {
    const stamp = fs.statSync(CATALOG).mtimeMs
    if (catalog?.stamp !== stamp) catalog = { stamp, read: import(`${pathToFileURL(CATALOG).href}?t=${stamp}`) }
    return catalog.read
  }
  const json = (value) => `JSON.parse(${JSON.stringify(JSON.stringify(value))})`

  return {
    name: 'ivy-guest-parts',
    resolveId: (id) => (OURS.test(id) ? PREFIX + id : null),
    async load(id) {
      if (!id.startsWith(PREFIX) || !OURS.test(id.slice(1))) return null
      const part = id.slice(1 + 'virtual:'.length)

      if (/^(guest|site)-texts\//.test(part)) {
        const file = texts(part.split('/')[1])
        this.addWatchFile(file)
        return `export default ${json(pickTexts(JSON.parse(fs.readFileSync(file, 'utf8')), part.startsWith('site') ? SITE_TEXTS : GUEST_TEXTS))}`
      }

      this.addWatchFile(CATALOG)
      const { ANIMATED_DESIGNS, ANIMATED_INTROS } = await readCatalog()
      const ids = Object.keys(ANIMATED_DESIGNS)
      if (part === 'designs') {
        return `export default ${json(Object.fromEntries(ids.map((d) => {
          const { variants: _variants, ...design } = ANIMATED_DESIGNS[d]
          return [d, design]
        })))}`
      }
      if (part === 'design-looks') {
        return `export const looks = ${json(Object.fromEntries(ids.map((d) => [d, ANIMATED_DESIGNS[d].variants])))}
export const intros = ${json(ANIMATED_INTROS)}`
      }
      if (part === 'design-look-files') {
        return `export default {\n${ids.map((d) => `${JSON.stringify(d)}: () => import(${JSON.stringify(`virtual:design-look/${d}`)})`).join(',\n')}\n}`
      }
      return `export default ${json(ANIMATED_DESIGNS[part.slice('design-look/'.length)]?.variants || [])}`
    },
  }
}
