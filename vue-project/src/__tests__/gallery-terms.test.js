import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import mk from '@/i18n/locales/mk.json'
import FaqItem from '@/components/cards/FaqItem.vue'
import GallerySizeEstimate from '@/components/landingPage/GallerySizeEstimate.vue'
import { galleryDates, galleryFor, photoMegabytes } from '@/utils/packagePrice'

const GB = 1024 ** 3
const gallery = (id, name, gb, accessMonths) => ({ id, name, packageType: `GALLERY_${id}`, gallery: { storageBytes: gb * GB, uploadDays: 30, accessMonths } })
const basic = gallery('BASIC', 'Basic', 3, 12)
const premium = gallery('PREMIUM', 'Premium', 5, 24)
const i18n = createI18n({ legacy: false, locale: 'mk', messages: { mk } })

describe('until when a gallery works', () => {
  it('counts the uploading from the event and the access from the payment', () => {
    expect(galleryDates(basic.gallery, '2027-06-12', '2026-12-29')).toEqual({ upload: '2027-07-12', access: '2027-12-29', endsEarly: false })
    expect(galleryDates(premium.gallery, '2027-08-01T00:00:00', '2026-12-29')).toMatchObject({ upload: '2027-08-31', access: '2028-12-29' })
  })

  it('says when the access would end before the uploading', () => {
    expect(galleryDates(basic.gallery, '2027-12-20', '2026-12-29').endsEarly).toBe(true)
    expect(galleryDates(premium.gallery, '2027-12-20', '2026-12-29').endsEarly).toBe(false)
  })

  it('ends a year from 29 February on the 28th, and says nothing without the event\'s day', () => {
    expect(galleryDates(basic.gallery, '2028-03-01', '2028-02-29').access).toBe('2029-02-28')
    expect(galleryDates(basic.gallery, '', '2026-12-29')).toBeNull()
  })
})

describe('how much room the photos take', () => {
  it('picks the smallest gallery that holds them, or none', () => {
    const both = [premium, basic]
    expect(galleryFor(both, 0)).toBe(basic)
    expect(galleryFor(both, 3 * 1024)).toBe(basic)
    expect(galleryFor(both, 3 * 1024 + 1)).toBe(premium)
    expect(galleryFor(both, 5 * 1024 + 1)).toBeNull()
    expect(photoMegabytes({ guests: 100, photos: 6, mb: 5, video: 500 })).toBe(3500)
    expect(photoMegabytes({ guests: '', photos: -3, mb: 5, video: undefined })).toBe(0)
  })

  it('does not always lead to the dearer one, and says when both are too small', async () => {
    const w = mount(GallerySizeEstimate, { props: { galleries: [basic, premium] }, global: { plugins: [i18n] } })
    const answer = () => w.get('[data-testid=size-answer]').text()
    expect(answer()).toContain('„Basic“')
    await w.get('[data-testid=size-video]').setValue(500)
    expect(answer()).toMatch(/3,4 GB.*„Premium“/)
    await w.get('[data-testid=size-guests]').setValue(400)
    expect(answer()).toContain('ниту една')
    await w.get('[data-testid=size-photos]').setValue(0)
    await w.get('[data-testid=size-video]').setValue(0)
    expect(answer()).toBe('Потребни се околу 0 GB.')
  })
})

describe('the link of a question', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('is shown to copy by hand where the clipboard is not allowed', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: () => Promise.reject(new Error('denied')) } })
    const w = mount(FaqItem, { props: { itemId: 'gallery-access', question: 'Q', answer: 'A' }, global: { plugins: [i18n] } })
    await w.get('.faq-link').trigger('click')
    await flushPromises()
    expect(w.get('[data-testid=faq-address]').element.value).toMatch(/#gallery-access$/)
    expect(w.get('[role=status]').text()).toBe(mk.faq.copyByHand)
  })
})
