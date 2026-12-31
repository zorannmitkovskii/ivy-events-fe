import { describe, expect, it } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import mk from '@/i18n/locales/mk.json'
import GallerySizeEstimate from '@/components/landingPage/GallerySizeEstimate.vue'
import GuestDemo from '@/components/landingPage/GuestDemo.vue'
import { HOME_EXAMPLES } from '@/config/homeExamples'
import { galleryExamples } from '@/utils/packagePrice'

const GB = 1024 ** 3
const pkg = (packageType, name, price, gb) => ({ id: packageType, packageType, name, price, currentPrice: price, currency: 'MKD', gallery: gb ? { storageBytes: gb * GB, uploadDays: 30, accessMonths: gb === 3 ? 12 : 24 } : null })
const WEDDINGS = [pkg('INV_BASIC', 'Basic', 2999), pkg('INV_PRO', 'Pro', 4999)]
const GALLERIES = [pkg('GALLERY_BASIC', 'Basic', 2000, 3), pkg('GALLERY_PREMIUM', 'Premium', 3000, 5)]
const plugins = () => [createI18n({ legacy: false, locale: 'mk', messages: { mk } }), createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: {} }, { path: '/signup', name: 'signup', component: {} }, { path: '/contact', name: 'contact', component: {} }] })]

describe('the two worked examples', () => {
  it('cost 6.999 and 7.999, and come out as the calculator does', async () => {
    const [photos, video] = galleryExamples(WEDDINGS, GALLERIES, 'mk')
    expect([photos.total, photos.gallery, photos.price.replace(/\s/g, ' ')]).toEqual(['3.000', 'Basic', '6.999 ден.'])
    expect([video.total, video.gallery, video.price.replace(/\s/g, ' ')]).toEqual(['3.500', 'Premium', '7.999 ден.'])
    expect(galleryExamples([], GALLERIES, 'mk')).toEqual([])

    const w = mount(GallerySizeEstimate, { props: { galleries: GALLERIES, weddings: WEDDINGS }, global: { plugins: plugins() } })
    await flushPromises()
    expect(w.findAll('[data-testid=gallery-examples] li')).toHaveLength(2)
    expect(w.findAll('[data-testid=gallery-examples] li').map((li) => li.text()).join(' ')).not.toContain('..')
    expect(w.get('[data-testid=size-answer]').text()).toContain('„Basic“')
    await w.get('[data-testid=size-video]').setValue('500')
    expect(w.get('[data-testid=size-answer]').text()).toContain('„Premium“')
    // Too many decimals: said at the field, and no result beside it.
    await w.get('[data-testid=size-video]').setValue('72.004')
    expect(w.get('#size-video-error').text()).toBe(mk.qrGallery.size.errors.decimals)
    expect(w.find('[data-testid=size-answer]').exists()).toBe(false)
  })
})

describe('the example to try on the home page', () => {
  it('is for the occasion chosen at the top, and starts over with another one', async () => {
    const w = mount(GuestDemo, { props: { occasion: 'WEDDING' }, global: { plugins: plugins() } })
    for (const { category } of HOME_EXAMPLES) {
      await w.setProps({ occasion: category })
      const own = mk.home.examples[category].demo
      expect(w.get('[data-testid=demo-occasion]').text()).toBe(own.example)
      expect(w.get('[data-testid=demo-count] b').text()).toBe('12')
      await w.get('[data-testid=demo-seal]').trigger('click')
      expect(w.get('.names').text()).toContain(own.name)
      await w.get('[data-testid=demo-withGuest]').trigger('click')
      expect(w.get('[data-testid=demo-count] b').text()).toBe('14')
      await w.get('[data-testid=demo-no]').trigger('click')
      expect(w.get('[data-testid=demo-count] b').text()).toBe('12')
      await w.get('[data-testid=demo-withGuest]').trigger('click')
    }
  })
})
