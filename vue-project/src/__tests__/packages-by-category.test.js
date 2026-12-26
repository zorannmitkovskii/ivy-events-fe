import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { ref } from 'vue'
import en from '@/i18n/locales/en.json'
import mk from '@/i18n/locales/mk.json'
import sq from '@/i18n/locales/sq.json'
import { PackageCategoryEnum } from '@/enums/PackageCategory'

/** Every event category has its own packages (Zoran, 25.12.2026). */
const h = vi.hoisted(() => ({ cards: [], list: vi.fn() }))
vi.mock('@/services/publicCatalog.service', () => ({
  publicCatalogService: { vendorTypes: vi.fn(), eventCategories: () => Promise.resolve({ data: h.cards }) },
}))
vi.mock('@/services/package.service', () => ({ packageService: { listByCategory: h.list } }))
vi.mock('@/services/auth.service', () => ({ isAuthenticated: () => false, hasRole: () => false }))
vi.mock('vue-router', async () => ({
  ...(await vi.importActual('vue-router')),
  useRoute: () => ({ params: { lang: 'en' }, query: {} }),
  useRouter: () => ({ push: vi.fn() }),
}))

const { __resetPublicCatalog } = await import('@/composables/usePublicCatalog')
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
  h.list.mockReset().mockResolvedValue([])
})

describe('the public price list', () => {
  it('stays as it was while only weddings are open', async () => {
    const w = await tabsWith('WEDDING')
    expect(w.findAll('[role=tab]').map((b) => b.text())).toEqual([en.packages.tabs.invitation, en.packages.tabs.gallery])
    expect(h.list).toHaveBeenLastCalledWith('WEDDING')
  })

  it('has a tab for each open category, with its own packages', async () => {
    const w = await tabsWith('WEDDING', 'GRADUATION')
    const tabs = w.findAll('[role=tab]')
    expect(tabs.map((b) => b.text())).toEqual(['Weddings', 'Graduations', en.packages.tabs.gallery])
    await tabs[1].trigger('click')
    await flushPromises()
    expect(h.list).toHaveBeenLastCalledWith('GRADUATION')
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
