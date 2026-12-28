import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import {
  ANIMATED_DESIGNS, ANIMATED_INTROS, introFor, introsOf, isAnimatedDesign, isPremiumDesign, lookOfVariant, variantOfLook, variantsOf,
} from '@/animated'
import { composePage, loadDesignPage, loadIntroPage } from '@/animated/pages.js'
import { DESIGN_PRESETS } from '@/config/designPresets/index.js'
import { ANIMATED_ORDER } from '@/animated/order.js'
import { defaultThumbnail, inRankOrder } from '@/utils/templateCatalog'
import { hiddenContentFor, photoSectionsDrawn } from '@/utils/designSwitch'

const ids = Object.keys(ANIMATED_DESIGNS)
const file = (...p) => path.resolve(process.cwd(), ...p)

describe('every animated design', () => {
  it('is a preset, with its page, picture, four colourings and its own openings', () => {
    expect(ids).toHaveLength(300)
    for (const id of ids) {
      expect(DESIGN_PRESETS[id].family, id).toBe('animated')
      expect(fs.existsSync(file('src/animated/pages/designs', `${id}.html`)), id).toBe(true)
      expect(fs.existsSync(file('public', defaultThumbnail(`invitations/${id}`).slice(1))), `${id} thumbnail`).toBe(true)
      expect(ANIMATED_DESIGNS[id].variants, id).toHaveLength(4)
      // A premium opening ends exactly on its own cover, so it has just the one.
      expect(new Set(ANIMATED_DESIGNS[id].intros).size, id).toBeGreaterThanOrEqual(isPremiumDesign(id) ? 1 : 3)
      for (const intro of ANIMATED_DESIGNS[id].intros) {
        expect(ANIMATED_INTROS[intro], intro).toBeTruthy()
        expect(fs.existsSync(file('src/animated/pages/intros', `${intro}.html`)), intro).toBe(true)
      }
    }
  })

  it('keeps each colouring apart when it is saved as colours', () => {
    for (const id of ids) {
      for (const n of [1, 2, 3, 4]) expect(variantOfLook(id, lookOfVariant(id, n)), `${id} ${n}`).toBe(n)
    }
  })

  it('has colourings and openings named in mk, sq and en', () => {
    for (const lang of ['mk', 'sq', 'en']) {
      for (const id of ids) {
        for (const v of variantsOf(id, lang)) {
          expect(v.name, `${id} ${v.number} ${lang}`).toBeTruthy()
          if (lang !== 'mk') expect(v.name, `${id} ${v.number} ${lang}`).not.toMatch(/[а-ш]/i)
        }
        for (const i of introsOf(id, lang)) expect(i.name).toBeTruthy()
      }
    }
  })
})

describe('the premium designs', () => {
  it('are these ten weddings, the same ones as on the server (InvitationTemplateSeeder)', () => {
    expect(ids.filter(isPremiumDesign)).toEqual([
      'satin-bow', 'stitched-linen', 'gatefold-seal', 'magnolia-envelope', 'crystal-curtain',
      'ring-box', 'pearl-shell', 'porcelain-relief', 'velvet-album', 'garden-gate',
    ])
    expect(isPremiumDesign('coastal-breeze')).toBe(false)
    expect(isPremiumDesign('')).toBe(false)
  })
})

describe('the graduation designs', () => {
  const grad = ids.filter((id) => ANIMATED_DESIGNS[id].category === 'GRADUATION')

  it('are 20, and their demo shows no couple and no wedding photo', () => {
    expect(grad).toHaveLength(20)
    for (const id of grad) {
      const { category, defaultConfig, defaultItems } = DESIGN_PRESETS[id]
      expect(category, id).toBe('GRADUATION')
      expect(defaultConfig.groomName, id).toBe('')
      expect(defaultConfig.heroPhotoUrl, id).toBe('')
      expect(defaultConfig.galleryPhotos, id).toEqual([])
      expect(defaultItems.ourStory, id).toEqual([])
    }
  })

  it('leave the wedding designs with the wedding demo', () => {
    expect(DESIGN_PRESETS.ohrid.category).toBe('')
    expect(DESIGN_PRESETS.ohrid.defaultConfig.groomName).toBeTruthy()
  })
})

describe('the prom designs', () => {
  const prom = ids.filter((id) => ANIMATED_DESIGNS[id].category === 'PROM')

  it('are 20, and their demo is one person with no wedding photo', () => {
    expect(prom).toHaveLength(20)
    for (const id of prom) {
      const { category, defaultConfig, defaultItems } = DESIGN_PRESETS[id]
      expect(id).toMatch(/^prom-/)
      expect(category, id).toBe('PROM')
      expect(defaultConfig.brideName, id).toBeTruthy()
      expect(defaultConfig.groomName, id).toBe('')
      expect(defaultConfig.heroPhotoUrl, id).toBe('')
      expect(defaultConfig.galleryPhotos, id).toEqual([])
      expect(defaultItems.ourStory, id).toEqual([])
    }
  })
})

describe('the birthday designs', () => {
  const birthdays = ids.filter((id) => ANIMATED_DESIGNS[id].category === 'BIRTHDAY')
  const kids = birthdays.filter((id) => !ANIMATED_DESIGNS[id].group)
  const adults = birthdays.filter((id) => ANIMATED_DESIGNS[id].group === 'adult')

  it('for grown-ups are 55, with their own demo: no child, no playroom', () => {
    expect(adults).toHaveLength(55)
    const child = DESIGN_PRESETS[kids[0]].defaultConfig
    for (const id of adults) {
      const { category, defaultConfig, defaultItems } = DESIGN_PRESETS[id]
      expect(id).toMatch(/^bday-/)
      expect(category, id).toBe('BIRTHDAY')
      expect(defaultConfig.brideName, id).toBeTruthy()
      expect(defaultConfig.brideName, id).not.toBe(child.brideName)
      expect(defaultConfig.venue, id).not.toBe(child.venue)
      expect(defaultConfig.groomName, id).toBe('')
      expect(defaultConfig.heroPhotoUrl, id).toBe('')
      expect(defaultConfig.galleryPhotos, id).toEqual([])
      expect(defaultItems.ourStory, id).toEqual([])
      expect(ANIMATED_DESIGNS[id].intros[0], id).toBe(id)
    }
  })

  it('for children are 70, and their demo is one child with no wedding photo', () => {
    expect(kids).toHaveLength(70)
    for (const id of kids) {
      const { category, defaultConfig, defaultItems } = DESIGN_PRESETS[id]
      expect(id).toMatch(/^kids-/)
      expect(category, id).toBe('BIRTHDAY')
      expect(defaultConfig.brideName, id).toBeTruthy()
      expect(defaultConfig.groomName, id).toBe('')
      expect(defaultConfig.heroPhotoUrl, id).toBe('')
      expect(defaultConfig.galleryPhotos, id).toEqual([])
      expect(defaultItems.ourStory, id).toEqual([])
    }
  })

  it('offer an opening drawn in its own characters\' colours only with its own design', () => {
    for (const id of kids) {
      const [own, ...others] = ANIMATED_DESIGNS[id].intros
      expect(own, id).toBe(id)
      for (const intro of others) {
        expect(ANIMATED_DESIGNS[intro].variants.some((v) => v.t.vars), `${id}: ${intro}`).toBe(false)
      }
    }
  })
})

describe('the corporate designs', () => {
  const corp = ids.filter((id) => ANIMATED_DESIGNS[id].category === 'CORPORATE')

  it('are 50, and their demo is an event with no couple and no wedding photo', () => {
    expect(corp).toHaveLength(50)
    for (const id of corp) {
      const { category, defaultConfig, defaultItems } = DESIGN_PRESETS[id]
      expect(id).toMatch(/^corp-/)
      expect(category, id).toBe('CORPORATE')
      expect(defaultConfig.brideName, id).toBeTruthy()
      expect(defaultConfig.groomName, id).toBe('')
      expect(defaultConfig.heroPhotoUrl, id).toBe('')
      expect(defaultConfig.galleryPhotos, id).toEqual([])
      expect(defaultItems.ourStory, id).toEqual([])
    }
  })
})

describe('the saved look', () => {
  it('opens in the nearest colouring when a shade was retouched since', () => {
    const [id] = ids
    const look = lookOfVariant(id, 3)
    const nudge = (hex) => `#${(parseInt(hex.slice(1), 16) ^ 0x010101).toString(16).padStart(6, '0')}`
    expect(variantOfLook(id, { rootBg: nudge(look.rootBg), palette: { ...look.palette, accent: nudge(look.palette.accent) } })).toBe(3)
  })

  it('falls back to the first colouring and the default opening', () => {
    const [id] = ids
    expect(variantOfLook(id, {})).toBe(1)
    expect(introFor(id, 'envelop', 'white-gold-seal')).toBe(ANIMATED_DESIGNS[id].intros[0])
    expect(introFor(id, 'intro', ANIMATED_DESIGNS[id].intros[2])).toBe(ANIMATED_DESIGNS[id].intros[2])
  })

  it('knows only its own designs', () => {
    expect(isAnimatedDesign('coastal-breeze')).toBe(false)
    expect(isAnimatedDesign('')).toBe(false)
    expect(isAnimatedDesign('constructor')).toBe(false)
  })
})

describe('the pages', () => {
  it('get their runtime inline, and the translations only in another language', async () => {
    const [id] = ids
    const mk = await loadDesignPage(id, 'mk')
    expect(mk).toContain('window.POKANA')
    expect(mk).not.toMatch(/<script[^>]*src=/)
    expect(mk).not.toContain('window.PREVOD=')
    const intro = await loadIntroPage(ANIMATED_DESIGNS[id].intros[0], 'en')
    expect(intro).toContain('window.PREVOD=')
    await expect(loadDesignPage('nema', 'mk')).rejects.toThrow('unknown animated page')
  })

  it('never close the page\'s own script early', () => {
    const page = '<head><script src="../shared/pokana.js"></script></head>'
    const out = composePage(page, 'const x = "</script>$&"')
    expect(out).toBe('<head><script>const x = "<\\/script>$&"</script></head>')
    expect(() => composePage('<head></head>', 'x')).toThrow('without its runtime')
  })

  it('load nothing but fonts from outside', () => {
    for (const dir of ['designs', 'intros']) {
      for (const f of fs.readdirSync(file('src/animated/pages', dir))) {
        const html = fs.readFileSync(file('src/animated/pages', dir, f), 'utf8')
        const hosts = [...html.matchAll(/(?:src|href)="(https?:\/\/[^/"]+)/g)].map((m) => m[1])
        expect(hosts.filter((h) => !/^https:\/\/fonts\.(googleapis|gstatic)\.com$/.test(h)), f).toEqual([])
      }
    }
  })
})

describe('the editor', () => {
  it('lists the gallery photos of an animated design, whatever its opening', () => {
    const look = { storyFamily: 'animated', entryType: 'intro', entryVisible: false }
    expect(photoSectionsDrawn(look)).toEqual({ storyPhotos: false, collagePhotos: true })
    expect(hiddenContentFor(look, { collagePhotos: 3, storyDates: 2, chapterPhotos: 1 }).map((h) => h.kind)).toEqual(['chapterPhotos'])
  })
})

describe('every design', () => {
  it('has a cover picture', () => {
    for (const id of Object.keys(DESIGN_PRESETS)) {
      expect(fs.existsSync(file('public', defaultThumbnail(`invitations/${id}`).slice(1))), id).toBe(true)
    }
  })
})

describe('the order the animated designs are offered in', () => {
  it('places every design exactly once', () => {
    expect([...ANIMATED_ORDER].sort()).toEqual([...ids].sort())
  })

  it('moves only the animated designs, among the places they hold', () => {
    const tpl = (id) => ({ path: `invitations/${id}` })
    const listed = ['rose-marble', 'coastal-breeze', 'minimal', 'editorial', 'magazine-cover'].map(tpl)
    expect(inRankOrder(listed).map((t) => t.path.split('/')[1]))
      .toEqual(['magazine-cover', 'coastal-breeze', 'minimal', 'editorial', 'rose-marble'])
    expect(listed[0].path).toBe('invitations/rose-marble')
  })
})
