import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import mk from '@/i18n/locales/mk.json'
import sq from '@/i18n/locales/sq.json'
import en from '@/i18n/locales/en.json'
import { ApiError } from '@/services/apiError'

/**
 * TD-12 §7 (FE): the vendor's "Plan and payment" page in every status, the
 * portal banner, the founder badge, a hidden profile, and the admin's plans
 * page and prices.
 */

const m = vi.hoisted(() => ({
  rights: vi.fn(), plan: vi.fn(), saveBilling: vi.fn(), checkout: vi.fn(), download: vi.fn(),
  featured: vi.fn(), list: vi.fn(), extend: vi.fn(), exempt: vi.fn(), founder: vi.fn(), prices: vi.fn(), savePrices: vi.fn(),
  redirect: vi.fn(), can: vi.fn(() => true), routeName: 'vendor.dashboard',
}))

vi.mock('@/services/vendorPlan.service', () => ({
  unwrapPlan: (res) => (res && typeof res === 'object' && 'data' in res ? res.data : res),
  vendorPlanService: { featured: m.featured, rights: m.rights, plan: m.plan, saveBilling: m.saveBilling, checkout: m.checkout, download: m.download },
  adminVendorPlanService: { list: m.list, extend: m.extend, exempt: m.exempt, founder: m.founder, prices: m.prices, savePrices: m.savePrices },
}))
vi.mock('@/utils/redirectToCpay', () => ({ redirectToCpay: m.redirect }))
vi.mock('@/composables/usePrivileges', () => ({ usePrivileges: () => ({ can: m.can }) }))
vi.mock('vue-router', async () => ({
  ...(await vi.importActual('vue-router')),
  useRoute: () => ({ name: m.routeName, params: { lang: 'mk' }, query: {} }),
  useRouter: () => ({ push: vi.fn() }),
}))

const { useVendorPlan, bannerFor, daysUntil } = await import('@/composables/useVendorPlan')
const VendorPlanPage = (await import('@/pages/vendorDashboard/VendorPlanPage.vue')).default
const VendorPlanBanner = (await import('@/components/vendor/VendorPlanBanner.vue')).default
const AdminVendorPlansPage = (await import('@/pages/adminDashboard/AdminVendorPlansPage.vue')).default
const VendorPlanPricesPanel = (await import('@/components/admin/VendorPlanPricesPanel.vue')).default

const i18n = createI18n({ legacy: false, locale: 'mk', fallbackLocale: 'mk', messages: { mk, sq, en }, missingWarn: false, fallbackWarn: false })
const ok = (data) => ({ data })
const DAY = 24 * 60 * 60 * 1000
const inDays = (n) => new Date(Date.now() + n * DAY).toISOString()

const PRICES = [
  { plan: 'BASIC', period: 'MONTH', price: 490, listPrice: 490, currency: 'MKD' },
  { plan: 'BASIC', period: 'YEAR', price: 4900, listPrice: 4900, currency: 'MKD' },
]
const BILLING = { companyName: 'Студио ДООЕЛ', taxId: '4030001234567', address: 'Улица 1', city: 'Скопје', vatPayer: true }

function planOf(extra) {
  return {
    vendorId: 'v-1', plan: 'BASIC', status: 'ACTIVE', paidUntil: inDays(60), graceEndsAt: inDays(67),
    founder: false, prices: PRICES, history: [], documents: [], billing: BILLING,
    bank: { payee: 'IvyEvents', bankName: 'Банка', account: '300000000000000' }, invoicesAreReal: false, ...extra,
  }
}

function show(component, props) {
  return mount(component, {
    props,
    global: { plugins: [i18n], stubs: { RouterLink: { template: '<a class="router-link"><slot /></a>' }, 'router-link': { template: '<a class="router-link"><slot /></a>' } } },
  })
}

function messages(locale) {
  return { mk, sq, en }[locale]
}

/** Every key the TD-12 screens ask for is there in all three languages. */
function keys(obj, prefix = '') {
  return Object.entries(obj).flatMap(([k, v]) => (v && typeof v === 'object' ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`]))
}

beforeEach(() => {
  i18n.global.locale.value = 'mk'
  useVendorPlan().reset()
  for (const fn of Object.values(m)) if (typeof fn === 'function' && fn.mockReset) fn.mockReset()
  m.can.mockReturnValue(true)
  m.routeName = 'vendor.dashboard'
})

describe('the texts', () => {
  it('mk, sq and en have the same vendorPlan keys and the admin tab', () => {
    const base = keys(mk.vendorPlan).sort()
    for (const locale of ['sq', 'en']) {
      expect(keys(messages(locale).vendorPlan).sort()).toEqual(base)
      expect(messages(locale).adminAddOns.tabs.vendorPlans).toBeTruthy()
    }
  })
})

describe('the plan page', () => {
  it('shows a founder in the free period with both prices from the server', async () => {
    m.plan.mockResolvedValue(ok(planOf({ status: 'FREE_PERIOD', founder: true, paidUntil: '2027-04-30T22:00:00Z',
      prices: [{ ...PRICES[0], price: 340 }, { ...PRICES[1], price: 3430 }] })))
    const wrapper = show(VendorPlanPage)
    await flushPromises()
    expect(wrapper.get('[data-testid="plan-status"]').text()).toContain('01.05.2027')
    expect(wrapper.get('[data-testid="plan-status"]').text()).toContain('Бесплатен период')
    expect(wrapper.find('[data-testid="plan-founder"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="price-MONTH"]').text()).toContain('340')
    expect(wrapper.get('[data-testid="price-YEAR"]').text()).toContain('3.430')
  })

  it.each([
    ['ACTIVE', 'Активен до'],
    ['GRACE', 'Истечен'],
    ['HIDDEN', 'скриен'],
    ['EXEMPT', 'Без наплата'],
  ])('shows the %s status', async (status, text) => {
    m.plan.mockResolvedValue(ok(planOf({ status })))
    const wrapper = show(VendorPlanPage)
    await flushPromises()
    expect(wrapper.get('[data-testid="plan-status"]').text()).toContain(text)
    expect(wrapper.find('[data-testid="plan-founder"]').exists()).toBe(false)
  })

  it('says there is no plan before approval', async () => {
    m.plan.mockResolvedValue(ok(planOf({ status: null, paidUntil: null })))
    const wrapper = show(VendorPlanPage)
    await flushPromises()
    expect(wrapper.get('[data-testid="plan-status"]').text()).toContain(mk.vendorPlan.status.NONE)
  })

  it('asks for the company before paying', async () => {
    m.plan.mockResolvedValue(ok(planOf({ billing: null })))
    const wrapper = show(VendorPlanPage)
    await flushPromises()
    expect(wrapper.find('[data-testid="billing-needed"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="pay-card"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="pay-bank"]').attributes('disabled')).toBeDefined()
  })

  it('pays by card with the shown amount and goes to CPay', async () => {
    m.plan.mockResolvedValue(ok(planOf()))
    m.checkout.mockResolvedValue(ok({ paymentId: 'p-1', method: 'CARD', redirect: { paymentUrl: 'https://cpay.test/pay', fields: { a: '1' } } }))
    const wrapper = show(VendorPlanPage)
    await flushPromises()
    await wrapper.get('[data-testid="pay-card"]').trigger('click')
    await flushPromises()
    expect(m.checkout).toHaveBeenCalledWith({ plan: 'BASIC', period: 'YEAR', method: 'CARD', amount: 4900 })
    expect(m.redirect).toHaveBeenCalledWith('https://cpay.test/pay', { a: '1' })
  })

  it('shows the account and the reference after a bank transfer', async () => {
    m.plan.mockResolvedValue(ok(planOf()))
    m.checkout.mockResolvedValue(ok({ paymentId: 'p-2', method: 'BANK', amount: 4900, currency: 'MKD', reference: 'IVY-ABC123',
      bank: { payee: 'IvyEvents', bankName: 'Банка', account: '300000000000000' } }))
    const wrapper = show(VendorPlanPage)
    await flushPromises()
    await wrapper.get('[data-testid="pay-bank"]').trigger('click')
    await flushPromises()
    const result = wrapper.get('[data-testid="bank-result"]').text()
    expect(result).toContain('IVY-ABC123')
    expect(result).toContain('4.900')
    expect(m.redirect).not.toHaveBeenCalled()
  })

  it('offers only the card while Ivy has no account to pay to', async () => {
    m.plan.mockResolvedValue(ok(planOf({ bank: null })))
    const wrapper = show(VendorPlanPage)
    await flushPromises()
    expect(wrapper.find('[data-testid="pay-card"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="pay-bank"]').exists()).toBe(false)
  })

  it('reloads the prices when the server says the price changed', async () => {
    m.plan.mockResolvedValueOnce(ok(planOf())).mockResolvedValue(ok(planOf({ prices: [PRICES[0], { ...PRICES[1], price: 5900 }] })))
    m.checkout.mockRejectedValue(new ApiError({ errorCode: 'CONFLICT_PRICE_CHANGED', status: 409, detail: 'Цената е сменета.' }))
    const wrapper = show(VendorPlanPage)
    await flushPromises()
    await wrapper.get('[data-testid="pay-card"]').trigger('click')
    await flushPromises()
    expect(m.plan).toHaveBeenCalledTimes(2)
    expect(wrapper.get('[data-testid="price-YEAR"]').text()).toContain('5.900')
    expect(m.redirect).not.toHaveBeenCalled()
  })

  it('lists the history and the documents', async () => {
    m.plan.mockResolvedValue(ok(planOf({
      history: [{ plan: 'BASIC', period: 'YEAR', startsAt: inDays(-10), endsAt: inDays(355), price: 4900, discountPct: 0, source: 'CARD' }],
      documents: [{ paymentId: 'p-1', provider: 'CPAY', status: 'SUCCESS', amount: 4900, createdAt: inDays(-10), invoice: true, proforma: false }],
    })))
    const wrapper = show(VendorPlanPage)
    await flushPromises()
    expect(wrapper.get('[data-testid="plan-history"]').text()).toContain(mk.vendorPlan.source.CARD)
    expect(wrapper.find('[data-testid="plan-documents"]').exists()).toBe(true)
  })
})

describe('the banner', () => {
  it('knows when to show', () => {
    const now = Date.now()
    const inDays = (n) => new Date(now + n * DAY).toISOString()
    expect(bannerFor({ status: 'ACTIVE', paidUntil: inDays(30) }, now)).toBe(null)
    expect(bannerFor({ status: 'ACTIVE', paidUntil: inDays(7) }, now)).toBe('ending')
    expect(bannerFor({ status: 'FREE_PERIOD', paidUntil: inDays(1) }, now)).toBe('ending')
    expect(bannerFor({ status: 'GRACE' }, now)).toBe('grace')
    expect(bannerFor({ status: 'HIDDEN' }, now)).toBe('hidden')
    expect(bannerFor({ status: 'EXEMPT', paidUntil: inDays(1) }, now)).toBe(null)
    expect(bannerFor(null, now)).toBe(null)
    expect(daysUntil(null)).toBe(null)
  })

  it('warns in grace with the day the profile will be hidden', async () => {
    m.plan.mockResolvedValue(ok(planOf({ status: 'GRACE', graceEndsAt: '2027-05-08T10:00:00Z' })))
    const wrapper = show(VendorPlanBanner)
    await flushPromises()
    expect(wrapper.get('[data-testid="vendor-plan-banner"]').text()).toContain('08.05.2027')
    expect(wrapper.find('.router-link').exists()).toBe(true)
  })

  it('says a hidden profile stays hidden until paid', async () => {
    m.plan.mockResolvedValue(ok(planOf({ status: 'HIDDEN' })))
    const wrapper = show(VendorPlanBanner)
    await flushPromises()
    expect(wrapper.get('[data-testid="vendor-plan-banner"]').text()).toContain(mk.vendorPlan.banner.hidden)
  })

  it('stays away with time left, and for members who may not see the plan', async () => {
    m.plan.mockResolvedValue(ok(planOf({ paidUntil: inDays(40) })))
    expect(show(VendorPlanBanner).find('[data-testid="vendor-plan-banner"]').exists()).toBe(false)
    await flushPromises()

    useVendorPlan().reset()
    m.can.mockReturnValue(false)
    m.plan.mockClear()
    const wrapper = show(VendorPlanBanner)
    await flushPromises()
    expect(m.plan).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="vendor-plan-banner"]').exists()).toBe(false)
  })
})

describe('the admin', () => {
  const rows = [
    { vendorId: 'v-1', name: 'Студио', slug: 'studio', city: 'Скопје', status: 'GRACE', paidUntil: inDays(-2), founder: true, companyName: 'Студио ДООЕЛ', taxId: '4030001234567' },
    { vendorId: 'v-2', name: 'Сала', slug: 'sala', city: 'Битола', status: 'EXEMPT', paidUntil: inDays(100), founder: false },
  ]

  it('filters the plans', async () => {
    m.list.mockResolvedValue(ok(rows))
    const wrapper = show(AdminVendorPlansPage)
    await flushPromises()
    expect(m.list).toHaveBeenLastCalledWith({})
    expect(wrapper.find('[data-testid="plan-row-v-1"]').text()).toContain(mk.vendorPlan.admin.statuses.GRACE)

    for (const [key, params] of [['expiring', { expiresInDays: 7 }], ['grace', { status: 'GRACE' }], ['hidden', { status: 'HIDDEN' }], ['founders', { founder: true }]]) {
      await wrapper.get(`[data-testid="plans-filter-${key}"]`).trigger('click')
      await flushPromises()
      expect(m.list).toHaveBeenLastCalledWith(params)
    }
  })

  it('extends a plan to the end of the chosen day with a note', async () => {
    m.list.mockResolvedValue(ok(rows))
    m.extend.mockResolvedValue(ok(null))
    const wrapper = show(AdminVendorPlansPage)
    await flushPromises()
    await wrapper.get('[data-testid="plan-row-v-1"]').findAll('button')[0].trigger('click')
    const form = wrapper.get('[data-testid="extend-form"]')
    await form.find('input[type="date"]').setValue('2027-06-30')
    await form.findAll('input')[1].setValue('Договор на саем')
    await form.trigger('submit')
    await flushPromises()
    // 30 June ends at midnight Skopje time (UTC+2 in summer).
    expect(m.extend).toHaveBeenCalledWith('v-1', { until: '2027-06-30T22:00:00.000Z', note: 'Договор на саем' })
    expect(wrapper.find('[data-testid="extend-form"]').exists()).toBe(false)
  })

  it('turns "no charge" and the founder flag off and on with a note', async () => {
    m.list.mockResolvedValue(ok(rows))
    m.exempt.mockResolvedValue(ok(null))
    m.founder.mockResolvedValue(ok(null))
    const prompt = vi.spyOn(window, 'prompt').mockReturnValue('причина')
    const wrapper = show(AdminVendorPlansPage)
    await flushPromises()
    const buttons = wrapper.get('[data-testid="plan-row-v-2"]').findAll('button')
    await buttons[1].trigger('click')
    await flushPromises()
    expect(m.exempt).toHaveBeenCalledWith('v-2', { on: false, note: 'причина' })
    await wrapper.get('[data-testid="plan-row-v-1"]').findAll('button')[2].trigger('click')
    await flushPromises()
    expect(m.founder).toHaveBeenCalledWith('v-1', { on: false, note: 'причина' })

    prompt.mockReturnValue(null)
    await wrapper.get('[data-testid="plan-row-v-1"]').findAll('button')[1].trigger('click')
    await flushPromises()
    expect(m.exempt).toHaveBeenCalledTimes(1)
    prompt.mockRestore()
  })

  it('saves the prices', async () => {
    m.prices.mockResolvedValue(ok([
      { plan: 'BASIC', period: 'MONTH', price: 490, currency: 'MKD', active: true },
      { plan: 'BASIC', period: 'YEAR', price: 4900, currency: 'MKD', active: true },
      { plan: 'FEATURED', period: 'MONTH', price: 1490, currency: 'MKD', active: false },
    ]))
    m.savePrices.mockImplementation(async (body) => ok(body))
    const wrapper = show(VendorPlanPricesPanel)
    await flushPromises()
    await wrapper.get('[data-testid="price-BASIC-MONTH"]').setValue(590)
    expect(wrapper.get('[data-testid="price-BASIC-YEAR"]').text()).toBe('5.900')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(m.savePrices).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ plan: 'BASIC', period: 'MONTH', price: 590 })]))
    expect(wrapper.text()).toContain(mk.vendorPlan.saved)
  })
})
