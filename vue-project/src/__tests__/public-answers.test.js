import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import mk from '@/i18n/locales/mk.json'
import { macedonianPlural } from '@/i18n'
import { withGalleryQuestion } from '@/utils/packagePrice'

/** What the public pages answer: the FAQ's address, the gallery example, a design's description. */

const lists = {
  WEDDING: [{ packageType: 'INV_BASIC', name: 'BASIC', price: 2999 }, { packageType: 'INV_PREMIUM', name: 'PREMIUM', price: 8999, gallery: { storageBytes: 5 * 1024 ** 3, uploadDays: 30, accessMonths: 24 } }],
  GALLERY: [{ packageType: 'GALLERY_BASIC', name: 'BASIC', price: 2000 }],
}
vi.mock('@/services/package.service', () => ({ packageService: { listByCategory: async (category) => lists[category] || [] } }))
vi.mock('@/services/faq.service', () => ({ faqService: { listActive: async () => [] } }))

const FaqPage = (await import('@/pages/FaqPage.vue')).default
const GalleryGuestDemo = (await import('@/components/landingPage/GalleryGuestDemo.vue')).default
const DemoBar = (await import('@/components/invitations/shared/DemoBar.vue')).default
const { forgetPackages } = await import('@/composables/usePackagePrices')

async function show(component, address, props = {}) {
  const empty = { template: '<i />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/:lang/invitations/:design', name: 'weddingInvitation', component: empty },
      { path: '/:lang/designs/:category', name: 'designsCategory', component: empty },
      { path: '/:lang/:page*', name: 'any', component: empty },
      { path: '/x/:lang/contact', name: 'contact', component: empty },
      { path: '/x/:lang/packages', name: 'packages', component: empty },
    ],
  })
  await router.push(address)
  const i18n = createI18n({ legacy: false, locale: 'mk', messages: { mk } })
  const stubs = { SitePage: { template: '<div><slot /></div>' }, Breadcrumb: true, TakeDesignLink: { template: '<a><slot /></a>' } }
  const wrapper = mount(component, { props, global: { plugins: [router, i18n], stubs }, attachTo: document.body })
  await flushPromises()
  return { wrapper, router }
}

beforeEach(() => forgetPackages())

describe('a count in Macedonian', () => {
  it('goes by the last digits', () => {
    const i18n = createI18n({ legacy: false, locale: 'mk', messages: { mk }, pluralRules: { mk: macedonianPlural } })
    const count = (n) => i18n.global.t('designs.count', { n }, n)
    expect([1, 11, 21, 91, 111].map(count)).toEqual(['1 дизајн', '11 дизајни', '21 дизајн', '91 дизајн', '111 дизајни'])
  })
})

describe('the price of an invitation with a gallery', () => {
  const total = (gallery) => withGalleryQuestion(mk.priceOverview.withGallery, lists.WEDDING, gallery, 'mk')?.answer

  it('follows the gallery and names the package that includes one', () => {
    expect(total(lists.GALLERY)).toMatch(/4\.999.*2\.999.*2\.000.*Premium за 8\.999/)
    expect(total([{ packageType: 'GALLERY_BASIC', name: 'BASIC', price: 2500 }])).toMatch(/5\.499.*2\.999.*2\.500.*Premium за 8\.999/)
  })

  it('is not said while a price is not known', () => {
    expect(total([])).toBeUndefined()
  })
})

describe('an answer has its own address', () => {
  const isOpen = (wrapper, id) => wrapper.get(`#${id} .faq-question`).attributes('aria-expanded') === 'true'

  it('written when it is opened, with the rest of the address kept, and taken off when closed', async () => {
    const { wrapper, router } = await show(FaqPage, '/mk/faq?utm_source=viber')
    await wrapper.get('#photos .faq-question').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/mk/faq?utm_source=viber#photos')
    expect(isOpen(wrapper, 'photos')).toBe(true)

    await wrapper.get('#photos .faq-question').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/mk/faq?utm_source=viber')
    expect(isOpen(wrapper, 'photos')).toBe(false)
  })

  it('opens an answer that comes with the prices', async () => {
    const { wrapper } = await show(FaqPage, '/mk/faq#wedding-with-gallery')
    expect(isOpen(wrapper, 'wedding-with-gallery')).toBe(true)
  })
})

describe('the gallery tried as a guest', () => {
  it('goes from three photos to a preview and an example that is not saved, and again', async () => {
    const { wrapper } = await show(GalleryGuestDemo, '/mk/qr-galerija', { pickTo: { name: 'packages', params: { lang: 'mk' }, query: { category: 'gallery' } } })
    const at = (id) => wrapper.find(`[data-testid="${id}"]`)
    const photos = wrapper.findAll('[data-testid="gallery-demo-photo"]')
    expect(photos).toHaveLength(3)
    expect(at('gallery-demo-preview').element.disabled).toBe(true)
    await photos[0].trigger('click')
    await photos[2].trigger('click')
    await at('gallery-demo-preview').trigger('click')
    expect(wrapper.findAll('.photos img')).toHaveLength(2)
    await at('gallery-demo-send').trigger('click')
    expect(at('gallery-demo-host').findAll('img')).toHaveLength(2)
    expect(at('gallery-demo-count').text()).toBe('2 фотографии')
    expect(at('gallery-demo-host').text()).toContain('Додадени се 2 примерни фотографии. Ништо не е зачувано.')
    expect(wrapper.get('a').attributes('href')).toContain('category=gallery')
    await at('gallery-demo-again').trigger('click')
    expect(wrapper.findAll('[aria-pressed="true"]')).toHaveLength(0)
    expect(at('gallery-demo-host').findAll('img')).toHaveLength(0)
  })
})

describe("the bar on a design's example", () => {
  it('has the name in the page language and says what the design is and costs', async () => {
    const { wrapper } = await show(DemoBar, '/mk/invitations/elegant-chateau')
    await vi.waitFor(() => expect(wrapper.find('[data-testid="design-about-price"]').exists()).toBe(true))
    const button = wrapper.get('[data-testid="demo-about"]')
    expect(button.text()).toContain('Елегантен замок')
    expect(button.attributes('aria-expanded')).toBe('false')
    await button.trigger('click')
    expect(button.attributes('aria-expanded')).toBe('true')
    const about = wrapper.get('[data-testid="design-about"]')
    expect(about.text()).toContain('Две дрвени врати')
    expect(about.text()).toContain('2.999')
    expect(about.findAll('li')).toHaveLength(2)
    await button.trigger('keydown', { key: 'Escape' })
    expect(button.attributes('aria-expanded')).toBe('false')
  })
})
