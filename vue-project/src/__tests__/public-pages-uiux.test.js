import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import mk from '@/i18n/locales/mk.json'
import en from '@/i18n/locales/en.json'
import sq from '@/i18n/locales/sq.json'

/**
 * The public pages of the UI/UX plan of 28.12.2026: the directory's four
 * states, the empty blog, the contact form opened from a link, FAQ addresses
 * and prices, the legal texts' contents.
 */

const session = vi.hoisted(() => ({ signedIn: false, home: '' }))
vi.mock('@/services/auth.service', async (original) => ({ ...(await original()), isAuthenticated: () => session.signedIn }))
vi.mock('@/router/landing', () => ({ homeForCurrentUser: () => session.home }))
const directory = vi.hoisted(() => ({ search: vi.fn(), cities: vi.fn(), featured: vi.fn() }))
const blog = vi.hoisted(() => ({ published: vi.fn() }))
const contact = vi.hoisted(() => ({ submitPublic: vi.fn() }))
const packages = vi.hoisted(() => ({ listByCategory: vi.fn() }))
const faq = vi.hoisted(() => ({ listActive: vi.fn() }))

vi.mock('@/services/vendorDirectory.service', () => ({ vendorDirectoryService: directory }))
vi.mock('@/services/content.service', () => ({ contentService: blog }))
vi.mock('@/services/contact.service', () => ({ contactService: contact }))
vi.mock('@/services/package.service', () => ({ packageService: packages }))
vi.mock('@/services/faq.service', () => ({ faqService: faq }))
vi.mock('@/services/tags.service', () => ({ tagsService: { catalog: vi.fn(async () => []) } }))
vi.mock('@/composables/usePublicCatalog', async () => {
  const { ref } = await import('vue')
  return { useVendorTypes: () => ({ codes: ref(['PHOTOGRAPHY']), load: vi.fn() }) }
})

const page = {
  directory: (await import('@/pages/VendorDirectoryPage.vue')).default,
  blog: (await import('@/pages/BlogPage.vue')).default,
  contact: (await import('@/pages/ContactPage.vue')).default,
  faq: (await import('@/pages/FaqPage.vue')).default,
  privacy: (await import('@/pages/PrivacyPolicyPage.vue')).default,
}
const { forgetPackages } = await import('@/composables/usePackagePrices')
const { internalRedirect } = await import('@/utils/internalRedirect')

const stubs = { SitePage: { template: '<div><slot /></div>' }, Breadcrumb: true, NewsletterSignup: true, VendorDirectoryCard: true }

async function show(component, path) {
  const Empty = { template: '<i />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/:lang/here', component: Empty },
      { path: '/:lang/vendors', name: 'VendorDirectory', component: Empty },
      { path: '/:lang/vendors/:category', name: 'VendorCategory', component: Empty },
      ...['BecomeVendor', 'designs', 'faq', 'contact', 'packages'].map((name) => ({ path: `/:lang/${name}`, name, component: Empty })),
    ],
  })
  await router.push(path)
  const i18n = createI18n({ legacy: false, locale: 'mk', messages: { mk, en, sq } })
  const wrapper = mount(component, { global: { plugins: [router, i18n], stubs } })
  await flushPromises()
  return { wrapper, router }
}

const testid = (wrapper, id) => wrapper.find(`[data-testid="${id}"]`)

beforeEach(() => {
  vi.resetAllMocks()
  directory.cities.mockResolvedValue([])
  directory.featured.mockResolvedValue([])
  faq.listActive.mockResolvedValue([])
  packages.listByCategory.mockResolvedValue([])
})

describe('the vendor directory', () => {
  const none = { content: [], totalPages: 0 }
  const some = { content: [{ id: '1', name: 'A' }], totalPages: 1 }

  it('with nobody in it says it is being prepared, with no filters', async () => {
    directory.search.mockResolvedValue(none)
    const { wrapper } = await show(page.directory, '/mk/here')
    expect(testid(wrapper, 'directory-empty').text()).toContain(mk.directory.step1)
    expect(wrapper.get('h1').text()).toBe(mk.directory.vendorsHeading)
    expect(document.head.querySelector('meta[name=robots]')?.content).toBe('noindex, follow')
    expect(testid(wrapper, 'directory-filters').exists()).toBe(false)
  })

  it('with nobody in it sends each person back to their own place', async () => {
    directory.search.mockResolvedValue(none)
    const link = async (signedIn, home) => {
      Object.assign(session, { signedIn, home })
      return testid((await show(page.directory, '/mk/here')).wrapper, 'directory-empty').get('a')
    }
    expect((await link(false, '')).text()).toBe(mk.directory.openProfile)
    const organizer = await link(true, '/mk/dashboard/events/overview')
    expect([organizer.text(), organizer.attributes('href')]).toEqual([mk.directory.backToEvent, '/mk/dashboard/events/overview'])
    const vendor = await link(true, '/mk/vendor/home')
    expect([vendor.text(), vendor.attributes('href')]).toEqual([mk.directory.backToPanel, '/mk/vendor/home'])
    session.signedIn = false
  })

  it('does not blame the filters of a link while the base is empty', async () => {
    directory.search.mockResolvedValue(none)
    const { wrapper } = await show(page.directory, '/mk/here?type=PHOTOGRAPHY')
    expect(testid(wrapper, 'directory-empty').exists()).toBe(true)
    expect(testid(wrapper, 'directory-no-match').exists()).toBe(false)
  })

  it('offers to clear filters that fit nobody', async () => {
    directory.search.mockImplementation(async ({ type }) => (type ? none : some))
    const { wrapper, router } = await show(page.directory, '/mk/here?type=PHOTOGRAPHY')
    expect(testid(wrapper, 'directory-no-match').text()).toContain('Нема совпаѓања.')
    expect(testid(wrapper, 'directory-filters').exists()).toBe(true)
    expect(wrapper.find('input[type="search"]').exists()).toBe(false)

    await testid(wrapper, 'directory-no-match').get('button').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({})
    expect(testid(wrapper, 'directory-results').exists()).toBe(true)
    expect(wrapper.find('input[type="search"]').exists()).toBe(true)
  })

  it('is found by search engines as soon as somebody is in it, but not in a trade nobody has', async () => {
    const robots = () => document.head.querySelector('meta[name=robots]')?.content
    directory.search.mockImplementation(async ({ type }) => (type === 'BAR_SERVICE' ? none : some))
    const { wrapper, router } = await show(page.directory, '/mk/vendors/bar-service')
    expect(testid(wrapper, 'directory-no-match').exists()).toBe(true)
    expect(robots()).toBe('noindex, follow')

    await testid(wrapper, 'directory-no-match').get('button').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/mk/vendors')
    expect(wrapper.get('h1').text()).toBe(mk.directory.heading)
    expect(robots()).toBeUndefined()
  })

  it('tells a failure apart from an empty list, and tries again', async () => {
    directory.search.mockRejectedValueOnce(new Error('down')).mockResolvedValue(some)
    const { wrapper } = await show(page.directory, '/mk/here')
    await testid(wrapper, 'directory-error').get('button').trigger('click')
    await flushPromises()
    expect(testid(wrapper, 'directory-results').exists()).toBe(true)
  })
})

describe('the blog with nothing published', () => {
  it('has no search, no filter and no subscription, and leads on', async () => {
    blog.published.mockResolvedValue({ data: [] })
    const { wrapper } = await show(page.blog, '/mk/here')
    expect(testid(wrapper, 'blog-empty').text()).toContain('Водичи за организација на настани')
    expect(wrapper.find('.bl-search').exists()).toBe(false)
    expect(wrapper.find('.filters').exists()).toBe(false)
    expect(wrapper.find('.bl-newsletter').exists()).toBe(false)
    expect(wrapper.findAll('a').map((a) => a.attributes('href'))).toEqual(['/mk/raspored-po-masi', '/mk/qr-galerija', '/mk/save-the-date'])
  })
})

describe('the contact form opened from a link', () => {
  async function send(wrapper) {
    await wrapper.get('input[type="text"]').setValue('Ана')
    await wrapper.get('input[type="email"]').setValue('ana@example.com')
    await wrapper.get('textarea').setValue('Здраво')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
  }

  it('picks the known topics, and the general one for anything else', async () => {
    for (const [topic, subject] of [['custom-design', 'customDesign'], ['partnership', 'partnership'], ['constructor', 'invitation'], ['', 'invitation']]) {
      const { wrapper } = await show(page.contact, `/mk/here?topic=${topic}`)
      expect(wrapper.get('select').element.value).toBe(subject)
      expect(contact.submitPublic).not.toHaveBeenCalled()
    }
  })

  it('shows the chosen design and sends it with the message', async () => {
    const { wrapper } = await show(page.contact, '/mk/here?topic=custom-design&design=elegant-chateau')
    const name = mk.onboarding.invitations.card.names['elegant-chateau']
    expect(testid(wrapper, 'contact-design').text()).toContain(name)

    await send(wrapper)
    expect(contact.submitPublic).toHaveBeenCalledWith(expect.objectContaining({
      subject: mk.contact.subjects.customDesign, message: `Здраво\n\nДизајн: ${name} (elegant-chateau)`,
    }))
  })

  it('sends nothing about a design that was removed or does not exist', async () => {
    const removed = await show(page.contact, '/mk/here?design=elegant-chateau')
    await testid(removed.wrapper, 'contact-design').get('button').trigger('click')
    await send(removed.wrapper)
    expect(contact.submitPublic).toHaveBeenLastCalledWith(expect.objectContaining({ message: 'Здраво' }))

    const unknown = await show(page.contact, '/mk/here?design=nema-takov')
    expect(testid(unknown.wrapper, 'contact-design').exists()).toBe(false)
  })

  it('keeps the message when sending fails', async () => {
    contact.submitPublic.mockRejectedValue(new Error('down'))
    const { wrapper } = await show(page.contact, '/mk/here')
    await send(wrapper)
    expect(wrapper.get('[role="alert"]').text()).not.toBe('')
    expect(wrapper.get('textarea').element.value).toBe('Здраво')
  })
})

describe('the questions', () => {
  it('have the same unique addresses in every language, and no typed prices', () => {
    const ids = (messages) => messages.faqPageFaqs.map((item) => item.id)
    expect(ids(mk)).toEqual(expect.arrayContaining(['payment', 'edit-after-sending', 'photos']))
    expect(new Set(ids(mk)).size).toBe(ids(mk).length)
    expect(ids(en)).toEqual(ids(mk))
    expect(ids(sq)).toEqual(ids(mk))
    for (const messages of [mk, en, sq]) {
      for (const item of messages.faqPageFaqs) expect(item.answer).not.toMatch(/\b\d[.,]\d{3}\b|990/)
    }
  })

  it('start with the three most asked, and open the one in the address', async () => {
    const { wrapper } = await show(page.faq, '/mk/here#photos')
    expect(wrapper.findAll('.faq-item').slice(0, 3).map((item) => item.attributes('id'))).toEqual(['payment', 'edit-after-sending', 'photos'])
    const expanded = wrapper.findAll('.faq-question').filter((b) => b.attributes('aria-expanded') === 'true')
    expect(expanded.map((b) => b.text())).toEqual(['Како гостите прикачуваат фотографии?'])
  })

  it('open payment when the address names nothing we have', async () => {
    const { wrapper } = await show(page.faq, '/mk/here#nema')
    expect(wrapper.get('#payment .faq-question').attributes('aria-expanded')).toBe('true')
  })

  it('take the sums from the event packages, never from the gallery sold alone', async () => {
    forgetPackages()
    packages.listByCategory.mockImplementation(async (category) => (category === 'WEDDING'
      ? [{ packageType: 'GALLERY_BASIC', currentPrice: 2000 }, { packageType: 'INV_PRO', currentPrice: 4999 }, { packageType: 'INV_BASIC', currentPrice: 2999 }]
      : Promise.reject(new Error('down'))))
    const { wrapper } = await show(page.faq, '/mk/here')
    const links = wrapper.get('#payment').findAll('a')
    expect(links[0].text()).toMatch(/од 2\.999\sден\./)
    expect(links[0].attributes('href')).toBe('/mk/packages?category=wedding')
    expect(links[1].text()).toBe(mk.eventCategories.items.birthdaysParties.title)
  })
})

describe('the privacy policy', () => {
  it('lists every section, each with an address, and keeps the full texts', async () => {
    const { wrapper } = await show(page.privacy, '/mk/here')
    const keys = Object.keys(mk.privacy.sections)
    expect(wrapper.findAll('.contents ol a').map((a) => a.attributes('href'))).toEqual(keys.map((key) => `/mk/here#${key}`))
    for (const key of [...keys, 'photos']) expect(wrapper.find(`[id="${key}"]`).exists()).toBe(true)
    for (const key of keys) expect(wrapper.text()).toContain(mk.privacy.sections[key].text)
  })
})

describe('the way back after signing in', () => {
  it('carries only an address inside the site', () => {
    expect(internalRedirect({ redirect: '/mk/dashboard' })).toEqual({ redirect: '/mk/dashboard' })
    for (const redirect of ['//evil.example', '/\\evil.example', 'https://evil.example', undefined, ['/mk']]) {
      expect(internalRedirect({ redirect })).toEqual({})
    }
  })
})
