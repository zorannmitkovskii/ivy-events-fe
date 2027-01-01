import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import mk from '@/i18n/locales/mk.json'
import sq from '@/i18n/locales/sq.json'
import en from '@/i18n/locales/en.json'
import { ApiError } from '@/services/apiError'

/** TD-13 §7 (FE): being featured in the portal in every state, the directory's row, and the admin's tab. */

const m = vi.hoisted(() => ({
  featured: vi.fn(), joinFeatured: vi.fn(), leaveFeatured: vi.fn(), checkout: vi.fn(), redirect: vi.fn(),
  adminFeatured: vi.fn(), grantFeatured: vi.fn(), releaseFeatured: vi.fn(), removeFromFeaturedList: vi.fn(), list: vi.fn(),
  search: vi.fn(), onTop: vi.fn(), cities: vi.fn(), catalog: vi.fn(), query: {},
}))

vi.mock('@/services/vendorPlan.service', () => ({
  unwrapPlan: (res) => (res && typeof res === 'object' && 'data' in res ? res.data : res),
  vendorPlanService: { featured: m.featured, joinFeatured: m.joinFeatured, leaveFeatured: m.leaveFeatured, checkout: m.checkout },
  adminVendorPlanService: { list: m.list, featured: m.adminFeatured, grantFeatured: m.grantFeatured,
    releaseFeatured: m.releaseFeatured, removeFromFeaturedList: m.removeFromFeaturedList },
}))
vi.mock('@/services/vendorDirectory.service', () => ({ vendorDirectoryService: { search: m.search, featured: m.onTop, cities: m.cities } }))
vi.mock('@/services/tags.service', () => ({ tagsService: { catalog: m.catalog } }))
vi.mock('@/composables/usePublicCatalog', () => ({ useVendorTypes: () => ({ codes: ['PHOTOGRAPHY'], load: vi.fn() }) }))
vi.mock('@/utils/redirectToCpay', () => ({ redirectToCpay: m.redirect }))
vi.mock('vue-router', async () => ({
  ...(await vi.importActual('vue-router')),
  useRoute: () => ({ params: { lang: 'mk' }, query: m.query }),
  useRouter: () => ({ push: vi.fn() }),
}))

const FeaturedPlanCard = (await import('@/components/vendor/FeaturedPlanCard.vue')).default
const FeaturedPlacesPanel = (await import('@/components/admin/FeaturedPlacesPanel.vue')).default
const AdminVendorPlansPage = (await import('@/pages/adminDashboard/AdminVendorPlansPage.vue')).default
const VendorDirectoryPage = (await import('@/pages/VendorDirectoryPage.vue')).default

const i18n = createI18n({ legacy: false, locale: 'mk', fallbackLocale: 'mk', messages: { mk, sq, en }, missingWarn: false, fallbackWarn: false })
const ok = (data) => ({ data })
const later = (hours) => new Date(Date.now() + hours * 3600 * 1000 + 30000).toISOString()

const PRICES = [
  { period: 'MONTH', price: 1490, basePrice: 1490, discountPct: 0, currency: 'MKD', kind: 'TERM', until: '2027-03-10T11:00:00Z' },
  { period: 'YEAR', price: 14900, basePrice: 14900, discountPct: 0, currency: 'MKD', kind: 'TERM', until: '2028-02-10T11:00:00Z' },
]
const viewOf = (extra) => ({
  onSale: true, salesFrom: '2027-01-31T23:00:00Z', type: 'PHOTOGRAPHY', city: 'Скопје', places: 3, free: 2,
  place: null, waiting: null, canBuy: true, canJoin: false, prices: PRICES, ...extra,
})
const at = (wrapper, id) => wrapper.find(`[data-testid="${id}"]`)

function show(component, props) {
  const link = { props: ['to'], template: '<a class="router-link" :href="typeof to === `string` ? to : to.name"><slot /></a>' }
  return mount(component, { props, attachTo: document.body, global: { plugins: [i18n],
    stubs: { RouterLink: link, 'router-link': link, SitePage: { template: '<div><slot /></div>' }, PageHero: true } } })
}
async function card(view, props = { billingReady: true, byInvoice: true }) {
  m.featured.mockResolvedValue(ok(view))
  const wrapper = show(FeaturedPlanCard, props)
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  for (const fn of Object.values(m)) if (typeof fn === 'function') fn.mockReset()
  m.query = {}
  sessionStorage.clear()
  i18n.global.locale.value = 'mk'
})
afterEach(() => { document.body.innerHTML = '' })

describe('the portal card', () => {
  it('is not there before the sale opens, unless an admin gave the place', async () => {
    expect(at(await card(viewOf({ onSale: false, canBuy: false, prices: [] })), 'featured-card').exists()).toBe(false)
    const given = await card(viewOf({ onSale: false, canBuy: false, prices: [],
      place: { status: 'ACTIVE', endsAt: '2027-02-10T11:00:00Z', city: 'Скопје', inOldGroup: false } }))
    expect(at(given, 'featured-state').text()).toContain('10.02.2027')
    expect(at(given, 'featured-free').exists()).toBe(false)
  })

  it('stays away when the server cannot say', async () => {
    m.featured.mockRejectedValue(new Error('down'))
    const wrapper = show(FeaturedPlanCard)
    await flushPromises()
    expect(at(wrapper, 'featured-card').exists()).toBe(false)
  })

  it('shows the free places and pays by card with the shown amount', async () => {
    m.checkout.mockResolvedValue(ok({ redirect: { paymentUrl: 'https://cpay.test', fields: { a: 1 } } }))
    const wrapper = await card(viewOf())
    expect(at(wrapper, 'featured-free').text()).toBe('Слободни 2 од 3')
    expect(at(wrapper, 'featured-price-YEAR').text()).toContain('14.900')
    await at(wrapper, 'featured-card-pay').trigger('click')
    await flushPromises()
    expect(m.checkout).toHaveBeenCalledWith({ plan: 'FEATURED', period: 'MONTH', method: 'CARD', amount: 1490 })
    expect(m.redirect).toHaveBeenCalledWith('https://cpay.test', { a: 1 })
  })

  it('shows where to send a transfer, and tells the page', async () => {
    m.checkout.mockResolvedValue(ok({ amount: 14900, reference: 'abc123', bank: { payee: 'Ivy', bankName: 'Банка', account: '300' } }))
    const wrapper = await card(viewOf())
    await wrapper.findAll('input[type="radio"]')[1].setValue(true)
    await at(wrapper, 'featured-bank-pay').trigger('click')
    await flushPromises()
    expect(m.checkout).toHaveBeenCalledWith({ plan: 'FEATURED', period: 'YEAR', method: 'BANK', amount: 14900 })
    expect(at(wrapper, 'bank-result').text()).toContain('abc123')
    expect(at(wrapper, 'bank-result').text()).toContain('3 работни дена')
    expect(wrapper.emitted('changed')).toHaveLength(1)
    expect(m.featured).toHaveBeenCalledTimes(2)
  })

  it('shows one amount when only the difference is paid', async () => {
    const wrapper = await card(viewOf({ prices: PRICES.map((p) => ({ ...p, price: 660, kind: 'DIFFERENCE' })) }))
    expect(at(wrapper, 'featured-difference').text()).toContain('660')
    expect(wrapper.findAll('input[type="radio"]')).toHaveLength(0)
    expect(at(wrapper, 'featured-card-pay').attributes('disabled')).toBeUndefined()
  })

  it('asks for the company and for the city first', async () => {
    const wrapper = await card(viewOf(), { billingReady: false })
    expect(at(wrapper, 'featured-card-pay').attributes('disabled')).toBeDefined()
    const noCity = await card(viewOf({ city: null, free: 0, canBuy: false, prices: [] }))
    expect(at(noCity, 'featured-no-city').find('a').attributes('href')).toBe('vendor.profile')
  })

  it.each([['CARD', 0.4, 'уште 24 мин.'], ['BANK', 70, 'уште 70 ч.'], ['OFFER', 47, 'уште 47 ч.']])(
    'says until when a %s hold lasts', async (holdReason, hours, left) => {
      const wrapper = await card(viewOf({ place: { status: 'HELD', holdReason, holdUntil: later(hours), city: 'Скопје' } }))
      expect(at(wrapper, 'featured-state').text()).toContain(left)
      expect(at(wrapper, 'featured-card-pay').exists()).toBe(true)
    })

  it('says when the place stayed in the old city', async () => {
    const wrapper = await card(viewOf({ city: 'Охрид', place: { status: 'ACTIVE', endsAt: '2027-03-01T11:00:00Z', city: 'Скопје', inOldGroup: true } }))
    expect(at(wrapper, 'featured-old-city').text()).toContain('Скопје')
    expect(at(wrapper, 'featured-old-city').text()).toContain('Охрид')
  })

  it('joins and leaves the list when all are taken', async () => {
    const full = viewOf({ free: 0, canBuy: false, canJoin: true })
    const waiting = viewOf({ free: 0, canBuy: false, waiting: { position: 2, paid: false } })
    m.joinFeatured.mockResolvedValue(ok(waiting))
    m.leaveFeatured.mockResolvedValue(ok(full))
    const wrapper = await card(full)
    expect(at(wrapper, 'featured-card-pay').exists()).toBe(false)
    await at(wrapper, 'featured-join').trigger('click')
    await flushPromises()
    expect(at(wrapper, 'featured-state').text()).toContain('2. на листата')
    await at(wrapper, 'featured-leave').trigger('click')
    await flushPromises()
    expect(at(wrapper, 'featured-join').exists()).toBe(true)
  })

  it('whoever paid too late is first and has nothing to press', async () => {
    const wrapper = await card(viewOf({ free: 0, canBuy: false, waiting: { position: 1, paid: true } }))
    expect(at(wrapper, 'featured-state').text()).toBe(mk.vendorPlan.featured.state.PAID_WAITING)
    expect(wrapper.findAll('button')).toHaveLength(0)
  })

  it('reloads when somebody took the last place', async () => {
    const wrapper = await card(viewOf({ free: 1 }))
    m.checkout.mockRejectedValue(new ApiError({ errorCode: 'FEATURED_FULL', status: 409, detail: 'taken' }))
    m.featured.mockResolvedValue(ok(viewOf({ free: 0, canBuy: false, canJoin: true })))
    await at(wrapper, 'featured-card-pay').trigger('click')
    await flushPromises()
    // The error texts come from the app's own i18n, which starts in English here.
    expect(wrapper.find('[role="alert"]').text()).toBe(en.errors.codes.FEATURED_FULL)
    expect(at(wrapper, 'featured-join').exists()).toBe(true)
  })
})

describe('the directory', () => {
  const vendor = (id) => ({ id, name: `Студио ${id}`, slug: `studio-${id}`, type: 'PHOTOGRAPHY', city: 'Скопје' })
  beforeEach(() => {
    m.cities.mockResolvedValue(ok(['Скопје']))
    m.catalog.mockResolvedValue(ok([]))
    m.search.mockResolvedValue(ok({ content: ['a', 'b', 'c'].map(vendor), totalPages: 2 }))
    m.onTop.mockResolvedValue(ok([vendor('b')]))
  })

  it('puts the featured on top and does not repeat them', async () => {
    m.query = { type: 'PHOTOGRAPHY', city: 'Скопје' }
    const wrapper = show(VendorDirectoryPage)
    await flushPromises()
    expect(m.onTop).toHaveBeenCalledWith({ type: 'PHOTOGRAPHY', city: 'Скопје', q: '', tag: '' })
    expect(at(wrapper, 'featured-row').text()).toContain('Студио b')
    expect(at(wrapper, 'directory-results').text()).not.toContain('Студио b')
    expect(at(wrapper, 'directory-results').findAll('li')).toHaveLength(2)
    expect(at(wrapper, 'directory-results').find('[data-testid="featured-badge"]').exists()).toBe(false)
  })

  it('says it is a paid place on touch and on focus, outside the link', async () => {
    m.query = { city: 'Скопје' }
    const wrapper = show(VendorDirectoryPage)
    await flushPromises()
    const badge = at(wrapper, 'featured-badge')
    const tip = wrapper.get('[role="tooltip"]')
    expect(badge.element.closest('a')).toBe(null)
    expect(badge.attributes('aria-describedby')).toBe(tip.attributes('id'))
    expect(tip.isVisible()).toBe(false)
    await badge.trigger('click')
    expect(tip.isVisible()).toBe(true)
    expect(tip.text()).toBe('Платено место')
    await badge.trigger('keydown', { key: 'Escape' })
    expect(tip.isVisible()).toBe(false)
    await badge.trigger('focus')
    expect(tip.isVisible()).toBe(true)
  })

  it('has no such row before a trade or a city is chosen', async () => {
    const wrapper = show(VendorDirectoryPage)
    await flushPromises()
    expect(m.onTop).not.toHaveBeenCalled()
    expect(at(wrapper, 'featured-row').exists()).toBe(false)
    expect(at(wrapper, 'directory-results').findAll('li')).toHaveLength(3)
  })

  it('lists everybody when the featured cannot be read', async () => {
    m.query = { city: 'Скопје' }
    m.onTop.mockRejectedValue(new Error('down'))
    const wrapper = show(VendorDirectoryPage)
    await flushPromises()
    expect(at(wrapper, 'directory-results').findAll('li')).toHaveLength(3)
  })
})

describe('the admin tab', () => {
  const group = { type: 'PHOTOGRAPHY', cityKey: 'skopje', city: 'Скопје', free: 1,
    places: [{ place: 1, vendorId: 'v-1', name: 'Студио', status: 'ACTIVE', endsAt: '2027-03-10T11:00:00Z', source: 'CARD' },
      { place: 2, vendorId: 'v-2', name: 'Фото', status: 'HELD', holdReason: 'BANK', holdUntil: '2027-02-12T11:00:00Z' }],
    waiting: [{ id: 'w-1', vendorId: 'v-3', name: 'Доцна', founder: false, paid: true, joinedAt: '2027-02-10T11:00:00Z' }] }
  beforeEach(() => {
    m.adminFeatured.mockResolvedValue(ok([group]))
    m.list.mockResolvedValue(ok([{ vendorId: 'v-1', name: 'Студио', city: 'Скопје', approvalStatus: 'APPROVED' },
      { vendorId: 'v-9', name: 'Суспендиран', approvalStatus: 'SUSPENDED' }]))
  })

  it('opens from the plans page', async () => {
    const wrapper = show(AdminVendorPlansPage)
    await flushPromises()
    expect(m.adminFeatured).not.toHaveBeenCalled()
    await at(wrapper, 'plans-tab-featured').trigger('click')
    await flushPromises()
    const shown = at(wrapper, 'featured-group-PHOTOGRAPHY-skopje').text()
    expect(shown).toContain('10.03.2027')
    expect(shown).toContain('Чека уплатница')
    expect(shown).toContain(mk.vendorPlan.admin.featured.paidLate)
    expect(at(wrapper, 'plans-filter-all').exists()).toBe(false)
  })

  it('gives, takes away and removes', async () => {
    for (const fn of [m.grantFeatured, m.releaseFeatured, m.removeFromFeaturedList]) fn.mockResolvedValue(undefined)
    vi.spyOn(window, 'prompt').mockReturnValue('грешка')
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const wrapper = show(FeaturedPlacesPanel)
    await flushPromises()
    expect(wrapper.findAll('option')).toHaveLength(2)
    const form = at(wrapper, 'grant-form')
    await form.find('select').setValue('v-1')
    await form.find('input[type="date"]').setValue('2027-06-30')
    await form.trigger('submit')
    await flushPromises()
    expect(m.grantFeatured).toHaveBeenCalledWith('v-1', { until: '2027-06-30T22:00:00.000Z', note: '' })
    const rows = at(wrapper, 'featured-group-PHOTOGRAPHY-skopje').findAll('li')
    await rows[0].findAll('button')[1].trigger('click')
    await flushPromises()
    expect(m.releaseFeatured).toHaveBeenCalledWith('v-1', { note: 'грешка' })
    await rows[2].find('button').trigger('click')
    await flushPromises()
    expect(m.removeFromFeaturedList).toHaveBeenCalledWith('w-1')
  })
})
