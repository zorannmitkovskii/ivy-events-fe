import { existsSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DESIGN_PRESETS } from '@/config/designPresets/index.js'
import { SHARE_VERSION } from '@/config/sharePictures.version.js'
import { sharePicture } from '@/config/sharePictures.js'
import { pagesFor } from '../../scripts/prerender-pages.mjs'
import { renderHtml } from '../../scripts/prerender-shared.mjs'
import { versionOf } from '../../scripts/share-version.mjs'
import mk from '@/i18n/locales/mk.json'

const BASE = 'https://ivyevents.mk'
const fileOf = (address) => resolve('public', new URL(address).pathname.slice(1))
const digest = (address) => createHash('sha256').update(readFileSync(fileOf(address))).digest('hex')

/** R30-16: what a messenger shows for a shared page. */
describe('the picture of a shared page', () => {
  it('exists for every public design and for the gallery in each language', () => {
    const addresses = [...Object.keys(DESIGN_PRESETS).map((design) => sharePicture(BASE, { design })),
      ...['mk', 'en', 'sq'].map((lang) => sharePicture(BASE, { page: 'qrGallery', lang })), sharePicture(BASE)]
    expect(addresses.filter((address) => !existsSync(fileOf(address)))).toEqual([])
  })

  it('has a version of these very pictures (run scripts/share-pictures.mjs after a change)', async () => {
    expect(SHARE_VERSION).toBe(await versionOf(resolve('public/share')))
  })

  it('is in the page before the app runs, its own for each design, and the site\'s where there is none', () => {
    const designs = ['art-deco', 'kids-dinosaurs', 'corp-gala'].map((id) => ({ id, name: id, kind: 'wedding', category: 'WEDDING' }))
    const pages = pagesFor('mk', { mk, en: mk, sq: mk }, { designs, categoryPages: [], categorySlug: (c) => c, categoryLabelKey: (c) => c }, BASE)
    const html = (...path) => renderHtml('<head></head>', pages.find((page) => page.segments.join('/') === ['mk', ...path].join('/')).seo, { ogType: 'website' })
    const picture = (text) => text.match(/property="og:image" content="([^"]+)"/)[1]

    const own = designs.map(({ id }) => picture(html('invitations', id)))
    expect(own).toEqual(designs.map(({ id }) => `${BASE}/share/${id}.jpg?v=${SHARE_VERSION}`))
    expect(new Set(own.map(digest)).size).toBe(3)
    expect(html('invitations', 'art-deco')).toContain(`<title>${mk.onboarding.invitations.card.names['art-deco']}`)
    expect(picture(html('qr-galerija'))).toBe(`${BASE}/share/qr-gallery-mk.jpg?v=${SHARE_VERSION}`)
    expect(picture(html('contact'))).toBe(`${BASE}/og-image.jpg`)
  })
})
