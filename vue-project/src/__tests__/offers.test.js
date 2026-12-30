import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { reactive } from 'vue'
import mk from '@/i18n/locales/mk.json'
import en from '@/i18n/locales/en.json'
import sq from '@/i18n/locales/sq.json'
import { pagesFor } from '../../scripts/prerender-pages.mjs'
import { CATEGORY_PAGES, categorySlug } from '@/utils/designSeo'
import { categoryLabelKey } from '@/helper/CategoryMapping.helper.js'
import { formatMoney } from '@/utils/agencyFormat'
import { answeredQuestions, galleryLimits, generalValues, packageName, weddingCombinations } from '@/utils/packagePrice'

/**
 * One offer, one price, wherever it is named (QA-02): the page as written at
 * build time, the cards and the comparison, the FAQ, and what is shown before
 * signing up. 17 offers x 3 languages = 51 combinations.
 *
 * The offers are e2e/support/offers.json, read from the public price list;
 * WeddingPackagesIT and FlywayMigrationsIT hold the server to the same ones.
 */
const h = vi.hoisted(() => ({ route: null, packages: {} }))
vi.mock('@/services/publicCatalog.service', () => ({
  publicCatalogService: { vendorTypes: vi.fn(), eventCategories: async () => ({ data: Object.keys(h.packages).map((category) => ({ category, available: true })) }) },
}))
vi.mock('@/services/package.service', () => ({ packageService: { listByCategory: async (category) => h.packages[category] } }))
vi.mock('@/services/auth.service', () => ({ isAuthenticated: () => false, hasRole: () => false }))
vi.mock('vue-router', async () => ({
  ...(await vi.importActual('vue-router')), useRoute: () => h.route, useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}))
const { forgetPackages } = await import('@/composables/usePackagePrices')
const { __resetPublicCatalog } = await import('@/composables/usePublicCatalog')
const { setChosenPackage, clearOnboarding } = await import('@/store/onboarding.store')
const PackagesSection = (await import('@/components/landingPage/PackagesSection.vue')).default
const PackageCompare = (await import('@/components/landingPage/PackageCompare.vue')).default
const ChosenPlan = (await import('@/components/landingPage/ChosenPlan.vue')).default

const messages = { mk, en, sq }
const LANGS = Object.keys(messages)
const OFFERS = JSON.parse(readFileSync('e2e/support/offers.json', 'utf8'))
const named = ([m, e, s]) => ({ mk: m, en: e, sq: s })

/** @param change what an offer costs in this test */
const packagesWith = (change = (price) => price) => Object.fromEntries(Object.entries(OFFERS).map(([packageCategory, offers]) => [packageCategory, offers.map((offer) => ({
  id: `${packageCategory}-${offer.type}`, packageCategory, packageType: offer.type, name: offer.name[0], nameI18n: named(offer.name),
  price: change(offer.price), currentPrice: change(offer.price), currency: 'MKD', gallery: offer.gallery,
  features: offer.features.map(([m, e, s, included]) => ({ name: m, nameI18n: named([m, e, s]), included })),
}))]))
const PACKAGES = packagesWith()
const ALL = Object.values(PACKAGES).flat()

const plain = (text) => text.replace(/<[^>]*>/g, ' ').replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ')
const money = (amount, lang) => plain(formatMoney(amount, 'MKD', lang))
const seo = (lang, packages = PACKAGES) => {
  const pages = pagesFor(lang, messages, { designs: [], categoryPages: CATEGORY_PAGES, categorySlug, categoryLabelKey, extraFaqs: {}, packages }, 'https://ivyevents.mk')
  return (path) => pages.find(({ segments }) => segments.join('/') === `${lang}/${path}`)
}
const nameOf = packageName
/** Every row of a table under the h1, with the cells as people read them. */
const tableRows = (html) => [...html.matchAll(/<tr>(.*?)<\/tr>/g)].map(([, row]) => [...row.matchAll(/<t[dh][^>]*>(.*?)<\/t[dh]>/g)].map(([, cell]) => plain(cell).trim()))

const show = async (component, lang) => {
  const i18n = createI18n({ legacy: false, locale: lang, messages: { [lang]: messages[lang] } })
  const wrapper = mount(component, { global: { plugins: [i18n], stubs: { RouterLink: { template: '<a><slot /></a>' } } } })
  await flushPromises()
  return wrapper
}

enableAutoUnmount(afterEach)
beforeEach(() => {
  forgetPackages()
  __resetPublicCatalog()
  clearOnboarding()
  h.packages = PACKAGES
})

/** The lowest package with a function, so a text cannot give it to a cheaper one. */
const LEVELS = {
  WEDDING: { 'распоред|седење': 'INV_PRO', 'Excel': 'INV_PRO', 'Spotify': 'INV_PREMIUM', 'список за DJ од CSV': 'INV_PREMIUM', 'буџет': 'INV_PREMIUM' },
  PARTY: { 'распоред|седење|мас': 'INV_PRO', 'Excel': 'INV_PRO' },
}

it('there are 17 offers, so 51 combinations', () => {
  expect(ALL.length * LANGS.length).toBe(51)
})

describe.each(LANGS)('in %s', (lang) => {
  const page = seo(lang)
  const packagesHtml = page('packages')

  it.each(ALL.map((pkg) => [`${pkg.packageCategory} ${pkg.packageType}`, pkg]))('%s says the same everywhere', async (_, pkg) => {
    const sum = money(pkg.currentPrice, lang)
    const name = nameOf(pkg, lang)

    // 1. The page a crawler reads, and its structured offer.
    const row = tableRows(packagesHtml.body).find((cells) => cells[1] === name && cells[2] === sum)
    expect(row, 'the price list in the page').toBeTruthy()
    expect(packagesHtml.seo.structuredData.itemListElement.filter(({ price }) => Number(price) === pkg.currentPrice).length).toBeGreaterThan(0)

    // 2. The card and the comparison, once Vue has the page.
    h.route = reactive({ params: { lang }, query: { category: categorySlug(pkg.packageCategory), view: 'all' }, hash: '' })
    const cards = (await show(PackagesSection, lang)).findAll('[data-testid=plan]')
    const card = cards.find((each) => each.get('h3').text().startsWith(name))
    expect(plain(card.get('.price').text()).replace(/\D/g, '')).toBe(String(pkg.currentPrice))
    const compare = await show(PackageCompare, lang)
    const place = compare.findAll('thead th').findIndex((th) => th.text() === name)
    expect(place).toBeGreaterThan(0)
    if (pkg.gallery) {
      const limits = Object.values(galleryLimits(pkg)).map((key) => messages[lang].packages.gallery.rows[key])
      for (const limit of limits) expect(compare.text(), limit).toContain(limit)
    }

    // 3. What is shown before signing up.
    setChosenPackage(pkg.packageType, pkg.packageCategory)
    const chosen = plain((await show(ChosenPlan, lang)).text())
    expect(chosen).toContain(name)
    expect(chosen).toContain(sum)
  })

  it('the FAQ names a package only with its own price', () => {
    const values = generalValues((category) => PACKAGES[category], lang)
    const items = [...messages[lang].faqPagePrices, ...messages[lang].faqPageFeatures]
    const answered = answeredQuestions(items, values)
    expect(answered).toHaveLength(items.length)
    const html = plain(page('faq').body)
    for (const { answer } of answered) expect(html).toContain(plain(answer))
  })

  it('a changed price leaves no old one in any text', () => {
    // Every offer a little dearer, the differences too: whatever still says an old sum was typed by hand.
    const changed = seo(lang, packagesWith((price) => Math.round(price * 1.013)))
    const old = [...new Set(ALL.map((pkg) => money(pkg.currentPrice, lang)))]
    for (const path of ['packages', 'faq', 'qr-galerija', 'designs/wedding', 'designs/corporate', 'designs/birthday']) {
      const text = plain(changed(path).body)
      for (const sum of old) expect(text.includes(` ${sum}`), `${path} still says ${sum}`).toBe(false)
    }
  })

  it('all five ways to a wedding with a gallery add up from the offers', () => {
    const { rows } = weddingCombinations(PACKAGES.WEDDING, PACKAGES.GALLERY)
    expect(rows.map(({ total }) => total)).toEqual([4999, 5999, 6999, 7999, 8999])
    for (const { total } of rows) expect(plain(packagesHtml.body)).toContain(money(total, lang))
  })
})

describe('what is in which package', () => {
  it.each(Object.entries(PACKAGES).filter(([category]) => category !== 'GALLERY'))('%s starts each function at the package the texts say', (category, packages) => {
    for (const [words, first] of Object.entries(LEVELS[category] ?? LEVELS.PARTY)) {
      const has = packages.filter((pkg) => pkg.features.some(({ name, included }) => included && new RegExp(words, 'i').test(name)))
      expect(has[0]?.packageType, `${category}: ${words}`).toBe(first)
    }
    const top = packages.at(-1)
    expect(top.gallery).toMatchObject({ storageBytes: 5 * 1024 ** 3, uploadDays: 30, accessMonths: 24 })
    expect(packages.slice(0, -1).every(({ gallery }) => !gallery)).toBe(true)
  })

  it("a wedding's Premium names its 5 GB once, and print is in no package", () => {
    for (const lang of LANGS) {
      const features = PACKAGES.WEDDING.at(-1).features.filter(({ included }) => included).map(({ nameI18n }) => nameI18n[lang])
      expect(features.filter((text) => /5\s?GB/.test(text)), lang).toHaveLength(1)
    }
  })
})
