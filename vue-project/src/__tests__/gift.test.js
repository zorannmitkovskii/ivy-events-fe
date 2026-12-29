import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import en from '@/i18n/locales/en.json'
import mk from '@/i18n/locales/mk.json'
import sq from '@/i18n/locales/sq.json'

/** TD-21: the small pieces of the gift pages and what leaves the browser. */
const h = vi.hoisted(() => ({ admin: false, publicGet: vi.fn(), publicPost: vi.fn(), get: vi.fn(), post: vi.fn() }))
vi.mock('@/services/auth.service', () => ({ isAuthenticated: () => h.admin, hasRole: (role) => h.admin && role === 'ADMIN' }))
vi.mock('@/services/backendApi', () => ({ default: { get: h.publicGet, post: h.publicPost } }))
vi.mock('@/services/api', () => ({ api: { get: h.get, post: h.post } }))
vi.mock('@/composables/useEmailVerification', () => ({ withVerifiedEmail: (action) => action() }))
vi.mock('vue-router', async () => ({ ...(await vi.importActual('vue-router')), useRoute: () => ({ params: { lang: 'mk' } }) }))

const { CARD_WORDS, giftDay, giftMoney, giftOrder, rememberGiftOrder, todayInSkopje } = await import('@/utils/gift')
const { giftsService } = await import('@/services/gifts.service')
const { useGiftOffer, forgetGiftOffer } = await import('@/composables/useGiftOffer')
const { withoutGiftKey } = await import('@/composables/useSiteAnalytics')
const GiftBand = (await import('@/components/gift/GiftBand.vue')).default
const GiftCard = (await import('@/components/gift/GiftCard.vue')).default
const i18n = createI18n({ legacy: false, locale: 'mk', messages: { mk } })

beforeEach(() => {
  h.admin = false
  for (const call of [h.publicGet, h.publicPost, h.get, h.post]) call.mockReset()
  localStorage.clear()
  forgetGiftOffer()
})
afterEach(() => vi.useRealTimers())

describe('money and days', () => {
  it('are written as people write them', () => {
    expect(giftMoney(4999)).toBe('4.999 ден.')
    expect(giftMoney('8999.00', 'MKD', 'sq')).toBe('8.999 MKD')
    expect(giftMoney(12.5, 'EUR')).toBe('12,50 EUR')
    expect(giftMoney(null)).toBe('')
    expect(giftDay('2028-06-28')).toBe('28.06.2028')
    expect(giftDay('2028-06-28T10:00:00')).toBe('28.06.2028')
    expect(giftDay(null)).toBe('')
  })

  it('today is the day in Skopje, not in UTC', () => {
    expect(todayInSkopje(new Date('2027-01-09T23:30:00Z'))).toBe('2027-01-10')
  })
})

describe('the return from the bank', () => {
  it('finds the gift of a payment started here, and only that one', () => {
    rememberGiftOrder('REF1', 'token-1', 'sq')
    expect(giftOrder('REF1')).toEqual({ token: 'token-1', lang: 'sq' })
    expect(giftOrder('REF2')).toBeNull()
    expect(giftOrder(undefined)).toBeNull()
  })

  it('keeps the last five and survives broken storage', () => {
    for (let n = 1; n <= 6; n += 1) rememberGiftOrder(`REF${n}`, `t${n}`)
    expect(giftOrder('REF1')).toBeNull()
    expect(giftOrder('REF6').token).toBe('t6')
    localStorage.setItem('gift:orders', '{broken')
    expect(giftOrder('REF6')).toBeNull()
  })
})

describe('who asks', () => {
  it('a visitor goes without a token, an administrator as themselves', async () => {
    h.publicGet.mockResolvedValue({ data: { success: true, data: { canBuy: false } } })
    expect(await giftsService.offer()).toEqual({ canBuy: false })
    expect(h.get).not.toHaveBeenCalled()

    h.admin = true
    h.get.mockResolvedValue({ success: true, data: { canBuy: true } })
    expect(await giftsService.offer()).toEqual({ canBuy: true })
    expect(h.publicGet).toHaveBeenCalledTimes(1)
  })

  it('a code goes in the body, never in the address', async () => {
    h.post.mockResolvedValue({ success: true, data: { due: 0 } })
    await giftsService.check('ev1', { code: 'IVY-K7QM-3XPA-9WDT' })
    await giftsService.redeem('ev1', { code: 'IVY-K7QM-3XPA-9WDT' })
    for (const [address, body] of h.post.mock.calls) {
      expect(address).not.toContain('K7QM')
      expect(body.code).toBe('IVY-K7QM-3XPA-9WDT')
    }
  })
})

describe('the links to the gift page', () => {
  const band = () => mount(GiftBand, { global: { plugins: [i18n], stubs: { RouterLink: { template: '<a><slot /></a>' } } } })
  const answer = (offer) => h.publicGet.mockResolvedValue({ data: { data: offer } })

  it('are hidden while sales are closed or the server does not answer, and ask once', async () => {
    answer({ canBuy: false, packages: [{}] })
    const closed = band()
    await flushPromises()
    expect(closed.find('[data-testid=gift-band]').exists()).toBe(false)
    await useGiftOffer().load()
    expect(h.publicGet).toHaveBeenCalledTimes(1)

    forgetGiftOffer()
    h.publicGet.mockRejectedValue(new Error('down'))
    const down = band()
    await flushPromises()
    expect(down.find('[data-testid=gift-band]').exists()).toBe(false)
  })

  it('are shown while gifts can be bought', async () => {
    answer({ canBuy: true, packages: [{ type: 'INV_PRO' }] })
    const open = band()
    await flushPromises()
    expect(open.text()).toContain(mk.gift.link)
  })
})

describe('the card', () => {
  it('has its own language, the code and no price', () => {
    const card = mount(GiftCard, { props: { names: 'Arta dhe Dritan', buyer: 'Teta', packageName: 'Elegant', code: 'IVY-K7QM-3XPA-9WDT', validUntil: '2028-06-28', lang: 'sq' } })
    expect(card.text()).toContain('Dhuratë për')
    expect(card.text()).toContain('IVY-K7QM-3XPA-9WDT')
    expect(card.text()).toContain('28.06.2028')
    expect(card.text()).not.toMatch(/MKD|ден/)
    expect(Object.keys(CARD_WORDS)).toEqual(['mk', 'sq', 'en'])
  })
})

describe('what statistics are told', () => {
  it("a gift's own page is counted without its key", () => {
    expect(withoutGiftKey('/mk/gift/abc-DEF_123')).toBe('/mk/gift/{id}')
    expect(withoutGiftKey('https://ivyevents.mk/sq/gift/abc?x=1')).toBe('https://ivyevents.mk/sq/gift/{id}?x=1')
    expect(withoutGiftKey('/mk/gift')).toBe('/mk/gift')
    expect(withoutGiftKey('')).toBe('')
  })
})

describe('the texts', () => {
  const texts = (node) => (typeof node === 'string' ? [node] : Object.values(node).flatMap(texts))

  it('say in every language that nothing is refunded and what is left over is lost, and never offer SMS', () => {
    for (const locale of [mk, sq, en]) {
      expect(locale.gift.rules.noRefund).toBeTruthy()
      expect(locale.gift.rules.lost).toBeTruthy()
      expect(locale.terms.sections.gifts.text).toContain('18')
      expect(locale.privacy.sections.gifts.text).toContain('12')
      expect(texts(locale.gift).join(' ')).not.toMatch(/SMS/i)
    }
  })

  it('the sections of the terms and of the privacy page are numbered in order', () => {
    for (const locale of [mk, sq, en]) {
      for (const page of [locale.terms, locale.privacy]) {
        expect(Object.values(page.sections).map((section) => parseInt(section.title, 10)))
          .toEqual(Object.values(page.sections).map((_, i) => i + 1))
      }
    }
  })
})
