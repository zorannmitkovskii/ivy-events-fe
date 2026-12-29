import { describe, expect, it } from 'vitest'
import { categoryOfSlug, categorySlug, designSeoCopy, designSeoKind, designSeoText, isPersonalInvitation, hasCategoryPage, CATEGORY_PAGES } from '@/utils/designSeo'
import { ANIMATED_DESIGNS } from '@/animated/catalog.js'
import { DESIGN_PRESETS } from '@/config/designPresets/index.js'
import mk from '@/i18n/locales/mk.json'
import en from '@/i18n/locales/en.json'
import sq from '@/i18n/locales/sq.json'

/**
 * What a search engine is told about each design's demo and each catalogue
 * category. Every demo used to share one title, so none could be found.
 */

const demo = (design, query = {}) => ({ name: 'weddingInvitation', params: { lang: 'mk', design }, query })

describe('a design demo names itself', () => {
  it('a design with no category is a wedding design', () => {
    expect(designSeoKind('ohrid')).toBe('wedding')
    expect(designSeoCopy(demo('ohrid'))).toEqual({ base: 'seo.designDemo.wedding', values: { design: 'Ohrid' }, designId: 'ohrid' })
  })

  it("tells a child's birthday from a grown-up's", () => {
    const adult = Object.keys(ANIMATED_DESIGNS).find((id) => ANIMATED_DESIGNS[id].group === 'adult')
    const kids = Object.keys(ANIMATED_DESIGNS).find((id) => ANIMATED_DESIGNS[id].category === 'BIRTHDAY' && !ANIMATED_DESIGNS[id].group)
    expect(designSeoKind(adult)).toBe('birthday')
    expect(designSeoKind(kids)).toBe('birthdayKids')
  })

  it('every design in the app has copy in all three languages', () => {
    for (const id of Object.keys(DESIGN_PRESETS)) {
      const kind = designSeoKind(id)
      expect(kind, id).toBeTruthy()
      for (const messages of [mk, en, sq]) {
        expect(messages.seo.designDemo[kind].title, `${id} ${kind}`).toContain('{design}')
        expect(messages.seo.designDemo[kind].description).toBeTruthy()
      }
    }
  })

  it("is not used on somebody's invitation, an edit or a preview", () => {
    expect(designSeoCopy(demo('ohrid', { eventId: '7' }))).toBeNull()
    expect(designSeoCopy(demo('ohrid', { edit: 'true' }))).toBeNull()
    expect(designSeoCopy(demo('ohrid', { preview: '1', embed: '1' }))).toBeNull()
  })

  it('is told apart from a personal address, which is not a search result', () => {
    expect(isPersonalInvitation(demo('ohrid'))).toBe(false)
    expect(isPersonalInvitation(demo('ohrid', { utm_source: 'viber' }))).toBe(false)
    expect(isPersonalInvitation(demo('ohrid', { eventId: '7' }))).toBe(true)
  })

  it("says the design's name and what is on it in the page's language, else its own name", () => {
    const at = (key) => key.split('.').reduce((value, part) => value?.[part], mk)
    const t = (key, values = {}) => at(key).replace(/\{(\w+)\}/g, (_, name) => values[name])
    const copy = designSeoCopy(demo('garden-gate'))
    expect(designSeoText(copy, 'title', { t, te: (key) => !!at(key) })).toBe('Градинска порта: дигитална покана за свадба')
    expect(designSeoText(copy, 'description', { t, te: (key) => !!at(key) })).toMatch(/^Порта од ковано железо .*бели рози.*„Градинска порта“/)
    expect(designSeoText(copy, 'title', { t, te: () => false })).toBe('Garden Gate: дигитална покана за свадба')
  })

  it('says nothing about an address that names no design', () => {
    expect(designSeoCopy(demo('no-such-design'))).toBeNull()
  })
})

describe('a catalogue category has its own page', () => {
  it('maps a category to its address and back', () => {
    expect(categorySlug('WEDDING')).toBe('wedding')
    expect(categorySlug('BABY_SHOWER')).toBe('baby-shower')
    expect(categoryOfSlug('baby-shower')).toBe('BABY_SHOWER')
  })

  it('has a title, a description, a heading and a lead per page and language', () => {
    for (const category of CATEGORY_PAGES) {
      for (const messages of [mk, en, sq]) {
        expect(messages.seo.designsCategory[category].title).toBeTruthy()
        expect(messages.seo.designsCategory[category].description).toBeTruthy()
        expect(messages.designs.byCategory[category].title).toBeTruthy()
        expect(messages.designs.byCategory[category].lead).toBeTruthy()
      }
    }
  })

  it('uses the page copy only for a category that has one', () => {
    const route = (category) => ({ name: 'designsCategory', params: { lang: 'mk', category }, query: {} })
    expect(designSeoCopy(route('wedding'))).toEqual({ base: 'seo.designsCategory.WEDDING', values: {} })
    expect(designSeoCopy(route('baby-shower'))).toBeNull()
    expect(hasCategoryPage('BABY_SHOWER')).toBe(false)
  })

  it('keeps titles within what a search result shows', () => {
    // " | Ivy Events" is added to every title; about 60 characters are shown.
    for (const messages of [mk, en, sq]) {
      for (const category of CATEGORY_PAGES) {
        expect((messages.seo.designsCategory[category].title + ' | Ivy Events').length).toBeLessThanOrEqual(62)
      }
    }
  })
})
