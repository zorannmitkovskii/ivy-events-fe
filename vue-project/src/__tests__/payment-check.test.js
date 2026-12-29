import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createRouter, createMemoryHistory } from 'vue-router'
import en from '@/i18n/locales/en.json'
import mk from '@/i18n/locales/mk.json'
import sq from '@/i18n/locales/sq.json'

/**
 * IVA-10.4 — "Check my payment".
 *
 * The button asks `GET /api/payments/{reference}/status` (public, one word)
 * and says one of three things: paid, still waiting, did not succeed. After
 * "paid" on the packages page the token is refreshed and the lists reloaded,
 * so the package shows without a page reload.
 */

const publicGet = vi.fn()
const refreshAccessToken = vi.fn()
let ownedPackages = []
let packagesOnSale = []
const listByCategory = vi.fn(async () => packagesOnSale.map((p) => ({ ...p })))

vi.mock('@/services/backendApi', () => ({ default: { get: (...a) => publicGet(...a), post: vi.fn() } }))
vi.mock('@/services/api', () => ({ api: { get: vi.fn(), post: vi.fn() }, default: {} }))
vi.mock('@/services/auth.service', () => ({
  getPackages: () => [],
  refreshAccessToken: (...a) => refreshAccessToken(...a),
  isAuthenticated: () => true,
  getUserId: () => 'u1',
  hasRole: () => false,
}))
vi.mock('@/services/events.service', () => ({ eventsService: { getById: vi.fn() } }))
vi.mock('@/services/package.service', () => ({ packageService: { listByCategory: (...a) => listByCategory(...a) } }))
vi.mock('@/services/addOns.service', () => ({
  addOnsService: { forEvent: vi.fn(async () => ({ packages: ownedPackages, onSale: [], owned: [] })) },
}))
vi.mock('@/composables/useAuthUser', async () => {
  const { ref } = await import('vue')
  return { useAuthUser: () => ({ user: ref({ email: 'a@b.c' }), eventId: ref('ev-1') }) }
})
vi.mock('@/utils/redirectToCpay', () => ({ redirectToCpay: vi.fn() }))

const { paymentCheckOutcome, lastOrderRef, LAST_ORDER_REF_KEY } = await import('@/utils/paymentCheck')
const { ApiError } = await import('@/services/apiError')
const PaymentStatusCheck = (await import('@/components/payment/PaymentStatusCheck.vue')).default
const DashboardPackagesPage = (await import('@/pages/dashboard/DashboardPackagesPage.vue')).default

const REF = 'ab12cd34ef'
const LANGS = { mk, en, sq }

const makeI18n = (locale) => createI18n({ legacy: false, locale, messages: { en, mk, sq } })
const at = (w, id) => w.find(`[data-testid="${id}"]`)

function mountCheck(locale = 'mk', reference = REF) {
  return mount(PaymentStatusCheck, { props: { reference }, global: { plugins: [makeI18n(locale)] } })
}

async function press(w) {
  await at(w, 'payment-check-button').trigger('click')
  await flushPromises()
}

beforeEach(() => {
  vi.clearAllMocks()
  sessionStorage.clear()
  ownedPackages = []
  packagesOnSale = [
    { id: 'p-pro', packageType: 'INV_PRO', name: 'Pro', price: 1500, currency: 'MKD' },
    { id: 'p-prem', packageType: 'INV_PREMIUM', name: 'Premium', price: 2500, currency: 'MKD' },
  ]
  refreshAccessToken.mockResolvedValue({})
})

describe('the one word the server answers', () => {
  it.each([
    ['SUCCESS', 'paid'],
    ['PENDING', 'pending'],
    ['FAILED', 'failed'],
    ['CANCELED', 'failed'],
    ['EXPIRED', 'failed'],
    ['"success"\n', 'paid'],
    ['REFUNDED', 'unknown'],
    ['', 'unknown'],
    [null, 'unknown'],
  ])('%j is %s', (word, outcome) => {
    expect(paymentCheckOutcome(word)).toBe(outcome)
  })
})

describe('the button', () => {
  it('has its three answers worded in all three languages', () => {
    for (const messages of Object.values(LANGS)) {
      for (const key of ['button', 'checking', 'paid', 'pending', 'failed', 'notFound', 'error', 'pendingNotice']) {
        expect(messages.cpay.check[key], key).toBeTruthy()
      }
    }
  })

  for (const [locale, messages] of Object.entries(LANGS)) {
    it.each([
      ['SUCCESS', 'paid'],
      ['PENDING', 'pending'],
      ['FAILED', 'failed'],
      ['CANCELED', 'failed'],
      ['EXPIRED', 'failed'],
    ])(`${locale}: %s says "%s" and tells the page`, async (word, outcome) => {
      publicGet.mockResolvedValue({ data: word })
      const w = mountCheck(locale)

      await press(w)

      expect(publicGet).toHaveBeenCalledWith(`/api/payments/${REF}/status`)
      expect(at(w, 'payment-check-result').text()).toBe(messages.cpay.check[outcome])
      expect(at(w, 'payment-check-result').attributes('data-outcome')).toBe(outcome)
      expect(Object.keys(w.emitted())).toEqual(expect.arrayContaining([outcome]))
    })
  }

  it('an unknown reference (404) is not shown as a failed payment', async () => {
    publicGet.mockRejectedValue(new ApiError({ status: 404, errorCode: 'NF_OBJECT_NOT_FOUND', message: 'x' }))
    const w = mountCheck('en')

    await press(w)

    expect(at(w, 'payment-check-result').text()).toBe(en.cpay.check.notFound)
    expect(w.emitted('failed')).toBeUndefined()
  })

  it('a check that could not be made says so and settles nothing', async () => {
    publicGet.mockRejectedValue(Object.assign(new Error('Network Error'), { isAxiosError: true }))
    const w = mountCheck('en')

    await press(w)

    expect(at(w, 'payment-check-result').text()).toBe(en.cpay.check.error)
    for (const event of ['paid', 'pending', 'failed']) expect(w.emitted(event)).toBeUndefined()
  })

  it('a word it does not know is never turned into paid or failed', async () => {
    publicGet.mockResolvedValue({ data: 'REFUNDED' })
    const w = mountCheck('en')

    await press(w)

    expect(at(w, 'payment-check-result').text()).toBe(en.cpay.check.error)
    for (const event of ['paid', 'pending', 'failed']) expect(w.emitted(event)).toBeUndefined()
  })
})

describe('the packages page', () => {
  async function mountPage(locale = 'en') {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/:lang/dashboard/events/packages', component: DashboardPackagesPage }],
    })
    await router.push(`/${locale}/dashboard/events/packages`)
    await router.isReady()
    const w = mount(DashboardPackagesPage, { global: { plugins: [makeI18n(locale), router] } })
    await flushPromises()
    return w
  }

  it('offers nothing when this tab started no payment', async () => {
    const w = await mountPage()

    // The gift offer is asked for on every visit; a payment is not.
    expect(publicGet.mock.calls.filter(([path]) => path !== '/public/gifts/offer')).toEqual([])
    expect(at(w, 'pending-payment').exists()).toBe(false)
  })

  it('offers the check when the payment this tab started still waits', async () => {
    sessionStorage.setItem(LAST_ORDER_REF_KEY, REF)
    publicGet.mockResolvedValue({ data: 'PENDING' })

    const w = await mountPage()

    expect(at(w, 'pending-payment').text()).toContain(REF)
    await press(w)
    expect(at(w, 'payment-check-result').text()).toBe(en.cpay.check.pending)
    expect(refreshAccessToken).not.toHaveBeenCalled()
    expect(lastOrderRef()).toBe(REF)
  })

  it('after "paid" takes a fresh token and shows the package without a page reload', async () => {
    sessionStorage.setItem(LAST_ORDER_REF_KEY, REF)
    publicGet.mockResolvedValueOnce({ data: 'PENDING' })
    const w = await mountPage()
    expect(w.findAll('.package-card')).toHaveLength(2)
    const loadsBefore = listByCategory.mock.calls.length

    // The bank confirmed in the meantime; the event has the package now.
    publicGet.mockResolvedValueOnce({ data: 'SUCCESS' })
    refreshAccessToken.mockImplementation(async () => { ownedPackages = ['INV_PRO'] })
    await press(w)

    expect(at(w, 'payment-check-result').text()).toBe(en.cpay.check.paid)
    expect(refreshAccessToken).toHaveBeenCalledTimes(1)
    expect(listByCategory.mock.calls.length).toBeGreaterThan(loadsBefore)
    // The package that was bought is no longer offered; the upgrade still is.
    expect(w.findAll('.package-card')).toHaveLength(1)
    expect(w.get('.package-card').text()).toContain('Premium')
    expect(lastOrderRef()).toBe('')
  })

  it('after "did not succeed" forgets the reference, so a new payment may start', async () => {
    sessionStorage.setItem(LAST_ORDER_REF_KEY, REF)
    publicGet.mockResolvedValueOnce({ data: 'PENDING' }).mockResolvedValueOnce({ data: 'EXPIRED' })
    const w = await mountPage('mk')

    await press(w)

    expect(at(w, 'payment-check-result').text()).toBe(mk.cpay.check.failed)
    expect(lastOrderRef()).toBe('')
    expect(refreshAccessToken).not.toHaveBeenCalled()
  })

  it('a payment confirmed while the buyer was away is picked up on opening the page', async () => {
    sessionStorage.setItem(LAST_ORDER_REF_KEY, REF)
    publicGet.mockResolvedValue({ data: 'SUCCESS' })

    const w = await mountPage()

    expect(refreshAccessToken).toHaveBeenCalledTimes(1)
    expect(at(w, 'pending-payment').exists()).toBe(false)
    expect(lastOrderRef()).toBe('')
  })
})

/**
 * Follow-up to IVA-10: a payment started on another device. With no reference
 * in this tab the page asks `GET /events/{id}/payments/pending`.
 */
describe('a payment waiting from another device', () => {
  async function mountPage() {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/:lang/dashboard/events/packages', component: DashboardPackagesPage }],
    })
    await router.push('/en/dashboard/events/packages')
    await router.isReady()
    const w = mount(DashboardPackagesPage, { global: { plugins: [makeI18n('en'), router] } })
    await flushPromises()
    return w
  }

  it('shows the same notice and button when the server knows one', async () => {
    const { api } = await import('@/services/api')
    api.get.mockResolvedValue({ data: { reference: REF, startedAt: '2026-12-24T08:00:00Z' } })

    const w = await mountPage()

    expect(api.get).toHaveBeenCalledWith('/events/ev-1/payments/pending')
    expect(at(w, 'pending-payment').text()).toContain(REF)
    publicGet.mockResolvedValue({ data: 'PENDING' })
    await press(w)
    expect(publicGet).toHaveBeenCalledWith(`/api/payments/${REF}/status`)
    expect(at(w, 'payment-check-result').text()).toBe(en.cpay.check.pending)
  })

  it.each([
    ['null', async () => ({ data: null })],
    ['404 from a server without the endpoint', async () => { throw new ApiError({ status: 404, errorCode: 'NF_OBJECT_NOT_FOUND', message: 'x' }) }],
    ['a failed request', async () => { throw new Error('Network Error') }],
  ])('shows nothing on %s', async (_name, answer) => {
    const { api } = await import('@/services/api')
    api.get.mockImplementation(answer)

    const w = await mountPage()

    expect(api.get).toHaveBeenCalledWith('/events/ev-1/payments/pending')
    expect(at(w, 'pending-payment').exists()).toBe(false)
  })

  it('does not ask when this tab has its own reference', async () => {
    const { api } = await import('@/services/api')
    sessionStorage.setItem(LAST_ORDER_REF_KEY, REF)
    publicGet.mockResolvedValue({ data: 'PENDING' })

    await mountPage()

    expect(api.get).not.toHaveBeenCalledWith('/events/ev-1/payments/pending')
  })
})
