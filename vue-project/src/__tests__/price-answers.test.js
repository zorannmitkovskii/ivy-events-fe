import { describe, expect, it } from 'vitest'
import mk from '@/i18n/locales/mk.json'
import en from '@/i18n/locales/en.json'
import sq from '@/i18n/locales/sq.json'
import { paymentQuestions, sizeError, upgradeValues } from '@/utils/packagePrice'
import { sectionsOf } from '@/utils/packageFeatures'

const GB = 1024 ** 3
const pkg = (packageType, name, price, gallery = null) => ({ id: packageType, packageType, name, nameI18n: { mk: name, en: name, sq: name }, price, currentPrice: price, currency: 'MKD', gallery })
const room = (gb, accessMonths) => ({ storageBytes: gb * GB, uploadDays: 30, accessMonths })
const GALLERY = [pkg('GALLERY_BASIC', 'Basic', 2000, room(3, 12)), pkg('GALLERY_PREMIUM', 'Premium', 3000, room(5, 24))]
const party = (plan, top) => [pkg('INV_BASIC', 'Покана', 790), pkg('INV_PRO', plan, 1490), pkg('INV_PREMIUM', top, 3490, room(5, 24))]
const PACKAGES = {
  WEDDING: [pkg('INV_BASIC', 'Basic', 2999), pkg('INV_PRO', 'Pro', 4999), pkg('INV_PREMIUM', 'Premium', 8999, room(5, 24))],
  BIRTHDAY: party('Прослава', 'Спомени'), PROM: party('Прослава', 'Спомени'), GRADUATION: party('Прослава', 'Спомени'),
  CORPORATE: party('Настан', 'Комплет'),
}
const said = (category, messages = mk, locale = 'mk') => paymentQuestions(messages.packages.faq, category, upgradeValues(PACKAGES[category], GALLERY, category, locale))
const text = (items) => items.map(({ question, answer }) => `${question} ${answer}`).join('\n').replace(/\u00a0/g, ' ')

describe('the payment questions of an occasion', () => {
  it('name its own packages and its own sums', () => {
    const corporate = text(said('CORPORATE'))
    expect(corporate).toContain('за деловен настан, од „Настан“ (1.490 ден.) на „Комплет“ (3.490 ден.) доплаќате 2.000 ден.')
    expect(corporate).not.toMatch(/Прослава|Спомени|свадба/)
    const birthday = text(said('BIRTHDAY'))
    expect(birthday).toContain('од „Прослава“ (1.490 ден.) на „Спомени“ (3.490 ден.) доплаќате 2.000 ден.')
    expect(birthday).not.toMatch(/Настан“|Комплет|свадба/)
    expect(text(said('WEDDING'))).toContain('за свадба, од „Basic“ (2.999 ден.) на „Pro“ (4.999 ден.) доплаќате 2.000 ден.')
    // A wedding's largest package costs more than its parts: nothing is saved, nothing is said.
    expect(said('WEDDING')).toHaveLength(4)
  })

  it('leave no hole and no other occasion in any language', () => {
    for (const [locale, messages] of Object.entries({ mk, en, sq })) {
      for (const category of Object.keys(PACKAGES)) {
        const all = text(said(category, messages, locale))
        expect(all).not.toMatch(/[{}]|undefined/)
        for (const [other, words] of Object.entries(messages.packages.faq.occasions)) {
          if (other !== category) expect(all).not.toContain(`${words},`)
        }
      }
    }
  })

  it('stand without an example while the prices are not read', () => {
    expect(paymentQuestions(mk.packages.faq, 'CORPORATE', {})).toEqual([
      expect.objectContaining({ answer: mk.packages.faq.upgradeA }), expect.anything(), expect.anything(), expect.anything(),
    ])
  })
})

describe('a number of the estimate with too many decimals', () => {
  it('is refused before it is rounded out of sight', () => {
    expect(sizeError('video', 72.004)).toBe('decimals')
    expect(sizeError('video', 2120.004)).toBe('decimals')
    expect(sizeError('mb', 0.0000001)).toBe('decimals')
    for (const value of [72, 72.01, 2120.5, 0]) expect(sizeError('video', value)).toBe('')
    expect(sizeError('mb', -0.001)).toBe('negative')
    for (const messages of [mk, en, sq]) expect(messages.qrGallery.size.errors.decimals).toBeTruthy()
  })
})

describe('Spotify and the DJ list', () => {
  it('are two rows in the music part of the comparison', () => {
    const keys = ['Поврзана Spotify плејлиста за слушање', 'Увоз на список за DJ од CSV или TXT', 'Извоз на музички желби за DJ'].map((key) => ({ key: key.toLowerCase() }))
    expect(sectionsOf(keys)).toEqual([{ key: 'music', rows: keys }])
  })
})
