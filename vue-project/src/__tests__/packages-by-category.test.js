import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { reactive, ref } from 'vue'
import en from '@/i18n/locales/en.json'
import mk from '@/i18n/locales/mk.json'
import sq from '@/i18n/locales/sq.json'
import { PackageCategoryEnum } from '@/enums/PackageCategory'

/** Every event category has its own packages (Zoran, 25.12.2026). */
const h = vi.hoisted(() => ({ cards: [], list: vi.fn(), route: null }))
vi.mock('@/services/publicCatalog.service', () => ({
  publicCatalogService: { vendorTypes: vi.fn(), eventCategories: () => Promise.resolve({ data: h.cards }) },
}))
vi.mock('@/services/package.service', () => ({ packageService: { listByCategory: h.list } }))
vi.mock('@/services/auth.service', () => ({ isAuthenticated: () => false, hasRole: () => false }))
vi.mock('vue-router', async () => ({
  ...(await vi.importActual('vue-router')),
  useRoute: () => h.route,
  useRouter: () => ({ push: vi.fn(), replace: async ({ query, hash = '' }) => { Object.assign(h.route, { query, hash }) } }),
}))

const { __resetPublicCatalog } = await import('@/composables/usePublicCatalog')
const { forgetPackages } = await import('@/composables/usePackagePrices')
const { onboardingStore, setSelectedCategory } = await import('@/store/onboarding.store')
const ChosenPlan = (await import('@/components/landingPage/ChosenPlan.vue')).default
const PackageCompare = (await import('@/components/landingPage/PackageCompare.vue')).default
const { usePublishPrice } = await import('@/composables/usePublishPrice')
const PackagesSection = (await import('@/components/landingPage/PackagesSection.vue')).default
const i18n = createI18n({ legacy: false, locale: 'en', messages: { en } })

async function tabsWith(...open) {
  h.cards = ['WEDDING', 'GRADUATION', 'PROM'].map((category) => ({ category, available: open.includes(category) }))
  const w = mount(PackagesSection, { global: { plugins: [i18n], stubs: { RouterLink: { template: '<a><slot /></a>' } } } })
  await flushPromises()
  return w
}

enableAutoUnmount(afterEach)
beforeEach(() => {
  __resetPublicCatalog()
  forgetPackages()
  h.route = reactive({ params: { lang: 'en' }, query: {} })
  h.list.mockReset().mockResolvedValue([])
})

describe('the public price list', () => {
  it('stays as it was while only weddings are open', async () => {
    const w = await tabsWith('WEDDING')
    expect(w.findAll('[data-category]').map((b) => b.text())).toEqual([en.packages.tabs.invitation, en.packages.tabs.gallery])
    expect(h.list).toHaveBeenCalledWith('WEDDING')
  })

  it('says a wedding adds its gallery separately, with the price, and leads to it', async () => {
    h.list.mockImplementation(async (c) => (c === 'GALLERY'
      ? [{ id: 'g', packageType: 'GALLERY_BASIC', price: 2000, currentPrice: 2000, currency: 'MKD' }]
      : [{ id: 'w', packageType: 'INV_PRO', name: 'Pro', price: 4999, currentPrice: 4999, currency: 'MKD' }]))
    const w = await tabsWith('WEDDING', 'GRADUATION')
    expect(w.get('[data-testid=gallery-extra]').text()).toContain('2,000')
    await w.get('[data-category=GRADUATION]').trigger('click')
    await flushPromises()
    expect(w.find('[data-testid=gallery-extra]').exists()).toBe(false)
    await w.get('[data-category=WEDDING]').trigger('click')
    await flushPromises()
    await w.get('[data-testid=gallery-extra] button').trigger('click')
    expect(h.route.query).toEqual({ category: 'gallery' })
    // To the cards of the galleries, not to wherever the page happened to be.
    expect(h.route.hash).toBe('#plans')
  })

  it('has a tab for each open category, with its own packages', async () => {
    const w = await tabsWith('WEDDING', 'GRADUATION')
    const tabs = w.findAll('[data-category]')
    expect(tabs.map((b) => b.text())).toEqual(['Weddings', 'Graduations', en.packages.tabs.gallery])
    await tabs[1].trigger('click')
    await flushPromises()
    expect(h.list).toHaveBeenLastCalledWith('GRADUATION')
    expect(h.route.query).toEqual({ category: 'graduation' })
  })
})

describe('the price cards', () => {
  const pkg = (id, packageType, name, price, features) => ({
    id, packageType, name, nameI18n: { en: name }, price, currentPrice: price, currency: 'MKD',
    features: features.map((text) => ({ name: text, nameI18n: { en: text }, included: true })),
  })
  const two = [pkg('1', 'INV_BASIC', 'Invitation', 1490, ['Map']), pkg('2', 'INV_PRO', 'Celebration', 2490, ['Map', 'Tables'])]

  it('two galleries show the same limits in the same places, and what the dearer one adds', async () => {
    h.route.query = { category: 'gallery' }
    const gallery = (id, type, name, price, features, gb, accessMonths) => ({
      ...pkg(id, type, name, price, features), packageCategory: 'GALLERY', gallery: { storageBytes: gb * 1024 ** 3, uploadDays: 30, accessMonths },
    })
    h.list.mockResolvedValue([
      gallery('g1', 'GALLERY_BASIC', 'Basic', 2000, ['До 3 GB слики', 'Прикачување 30 дена', 'QR-код', 'Пристап до галеријата 12 месеци'], 3, 12),
      gallery('g2', 'GALLERY_PREMIUM', 'Premium', 3000, ['До 5 GB слики', 'ZIP', 'Прикачување 30 дена', 'Пристап до галеријата 24 месеци'], 5, 24),
    ])
    const w = await tabsWith('WEDDING')
    const lists = w.findAll('[data-testid=plan]').map((card) => card.findAll('li').map((li) => li.text()))
    expect(lists[0]).toEqual(['3 GB for photos and videos', '12 months of access from the payment', 'QR code, no app for the guests', 'Download all photos in a ZIP'])
    expect(lists[1]).toEqual(['5 GB for photos and videos', '24 months of access from the payment', 'QR code, no app for the guests', 'Download all photos in a ZIP'])
    expect(w.findAll('[data-testid=gallery-all-from]').map((p) => p.text())).toEqual(['Everything in Basic, with 5 GB instead of 3 GB and 24 months of access instead of 12'])
    // Who sees the photos is said before the gallery is chosen, and until when they come in on both cards.
    expect(w.get('[data-testid=gallery-note]').text()).toContain(en.qrGallery.whoSees)
    expect(w.findAll('[data-testid=gallery-terms]')).toHaveLength(2)
    expect(w.findAll('[data-testid=plan]')[1].text()).toContain('1,000')

    const compare = mount(PackageCompare, { global: { plugins: [i18n] } })
    const cells = () => compare.findAll('tbody tr').map((tr) => tr.findAll('td b').map((b) => b.text()))
    expect(cells()).toEqual([['3 GB', '5 GB'], ['12 months', '24 months']])
    await compare.get('[data-testid=compare-all]').trigger('click')
    expect(compare.findAll('tbody tr').map((tr) => tr.get('th').text())).toEqual(Object.values(en.packages.gallery.compareRows))
    // What both have is in the table now, not in a list above it too.
    expect(compare.find('.shared').exists()).toBe(false)
  })

  it('say what the extra money brings and remember the plan with its occasion', async () => {
    h.route.query = { category: 'graduation' }
    h.list.mockResolvedValue(two)
    const w = await tabsWith('WEDDING', 'GRADUATION')
    const cards = w.findAll('[data-testid=plan]')
    expect(cards[1].text()).toContain('1,000')
    expect(cards[1].findAll('li').map((li) => li.text())).toEqual(['Tables'])
    await cards[1].get('a').trigger('click')
    expect(onboardingStore.selectedPackageType).toBe('INV_PRO')
    expect(onboardingStore.selectedPackageCategory).toBe('GRADUATION')

    // Shown again where the account is made, with its own occasion's price.
    const chosen = mount(ChosenPlan, { global: { plugins: [i18n], stubs: { RouterLink: { props: ['to'], template: '<a><slot /></a>' } } } })
    await flushPromises()
    expect(chosen.get('[data-testid=chosen-plan]').text()).toMatch(/Celebration.*2,490/)
    // An occasion chosen after the package has other prices.
    setSelectedCategory('BIRTHDAY')
    await flushPromises()
    expect(chosen.find('[data-testid=chosen-plan]').exists()).toBe(false)
    // The package picked after it is what they came for.
    await cards[1].get('a').trigger('click')
    await flushPromises()
    expect(chosen.get('[data-testid=chosen-plan]').text()).toMatch(/Celebration.*2,490/)
    setSelectedCategory('')

    const compare = mount(PackageCompare, { global: { plugins: [i18n] } })
    expect(compare.findAll('tbody tr').map((tr) => tr.get('th').text())).toEqual(['Tables'])
    await compare.get('[data-testid=compare-all]').trigger('click')
    expect(compare.findAll('tbody tr')).toHaveLength(2)
  })
})

describe('the common price list', () => {
  const plan = (packageType, name, price, gallery) => ({ id: packageType, packageCategory: 'PROM', packageType, name, price, currency: 'MKD', features: [], gallery })
  const five = { storageBytes: 5 * 1024 ** 3, uploadDays: 30, accessMonths: 24 }
  const three = [plan('INV_BASIC', 'Invitation', 790), plan('INV_PRO', 'Celebration', 1490), plan('INV_PREMIUM', 'Memories', 3490, five)]
  const show = async (premium) => {
    h.route.query = { category: 'prom' }
    h.list.mockImplementation(async (c) => (c === 'GALLERY'
      ? [{ packageCategory: 'GALLERY', packageType: 'GALLERY_PREMIUM', price: premium, currency: 'MKD', gallery: five }] : three))
    return tabsWith('WEDDING', 'PROM')
  }

  it('recommends the second package and says once what the third saves', async () => {
    const w = await show(3000)
    const badges = w.findAll('[data-testid=plan]').map((card) => card.findAll('.pop').map((b) => b.text()))
    expect(badges[0]).toEqual([])
    expect(badges[1]).toEqual(['Recommended'])
    expect(badges[2]).toHaveLength(1)
    expect(badges[2][0]).toMatch(/Save .*1,000/)
    expect(w.get('[data-testid=plan-parts]').text()).toMatch(/Celebration.*Separately: 1,490 \+ 3,000 = .*4,490/)
  })

  it('works the sum out from the prices', async () => {
    const w = await show(3200)
    expect(w.get('[data-testid=plan-parts]').text()).toMatch(/1,490 \+ 3,200 = .*4,690/)
    expect(w.get('[data-testid=plan-saving]').text()).toContain('1,200')
    expect(w.findAll('[data-testid=plan]')[2].get('.price').text()).toContain('3,490')
  })

  it('claims no saving when the parts cost no more', async () => {
    const w = await show(2000)
    expect(w.find('[data-testid=plan-saving]').exists()).toBe(false)
    expect(w.find('[data-testid=plan-parts]').exists()).toBe(false)
  })
})

describe('a company\'s event', () => {
  it('has its packages described in its own words', async () => {
    h.route.query = { category: 'corporate' }
    h.list.mockResolvedValue([{ id: '1', packageType: 'INV_PRO', name: 'Event', price: 2490, currency: 'MKD', features: [] }])
    h.cards = [{ category: 'CORPORATE', available: true }]
    const w = mount(PackagesSection, { global: { plugins: [i18n], stubs: { RouterLink: { template: '<a><slot /></a>' } } } })
    await flushPromises()
    expect(w.get('.desc').text()).toBe(en.packages.whoForCorporate.INV_PRO)
  })
})

describe('the "from" price of publishing', () => {
  it('waits for the category and follows it', async () => {
    h.list.mockImplementation(async (c) => (c === 'PROM' ? [{ price: 700 }] : []))
    const category = ref('')
    let price
    mount({ setup() { price = usePublishPrice(ref('en'), category); return () => null } })
    await flushPromises()
    expect(h.list).not.toHaveBeenCalled()
    category.value = 'PROM'
    await flushPromises()
    expect(price.value).toContain('700')
  })
})

describe('the admin package form', () => {
  it('names every package category in each language', () => {
    for (const messages of [mk, en, sq]) {
      for (const c of Object.values(PackageCategoryEnum)) expect(messages.adminPackages.categories[c], c).toBeTruthy()
    }
  })
})
