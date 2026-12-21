import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import en from '@/i18n/locales/en.json'

/**
 * The second round of the creation flow (21.12): no category question with one
 * category open, no list of faults before anything was tried, the field to fix
 * brought out from behind the header, and one click from a design to its editor.
 */
const h = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), cards: [], fail: false }))
const route = { params: { lang: 'en' }, query: {} }
vi.mock('vue-router', async () => ({
  ...(await vi.importActual('vue-router')),
  useRoute: () => route,
  useRouter: () => ({ push: h.push, replace: h.replace, resolve: (to) => ({ href: to.path || '' }) }),
  RouterLink: { props: ['to'], template: '<a><slot /></a>' },
}))
vi.mock('@/services/auth.service', () => ({ isAuthenticated: () => false, getUsername: () => null, hasRole: () => false }))
vi.mock('@/services/events.service', () => ({ eventsService: {} }))
vi.mock('@/services/publicCatalog.service', () => ({
  publicCatalogService: {
    eventCategories: async () => { if (h.fail) throw new Error('offline'); return { data: h.cards } },
    vendorTypes: async () => ({ data: [] }),
  },
}))
vi.mock('@/services/invitationTemplate.service', () => ({
  invitationTemplateService: { listByCategory: async () => [{ id: 't1', name: 'Coastal Breeze', path: 'invitations/coastal-breeze', active: true }] },
}))

const { __resetPublicCatalog } = await import('@/composables/usePublicCatalog')
const { onboardingStore, clearOnboarding, setSelectedCategory, setEventDetails } = await import('@/store/onboarding.store')
const CategoryPage = (await import('@/pages/onboarding/EventCategoryPage.vue')).default
const BasicsPage = (await import('@/pages/onboarding/EventBasicsPage.vue')).default
const DesignsPage = (await import('@/pages/onboarding/EventInvitationsPage.vue')).default

const WEDDING = { category: 'WEDDING', order: 1, available: true, sample: { en: 'A' }, types: ['WEDDING'] }
const SOON = { category: 'CORPORATE', order: 3, available: false, sample: { en: 'B' }, types: [] }
const BIRTHDAY = { category: 'BIRTHDAY', order: 2, available: true, sample: { en: 'C' }, types: ['BIRTHDAY_ADULT', 'BIRTHDAY_CHILD'] }
const BASICS = { brideName: 'Ana', groomName: 'Marko', date: '2099-06-12', time: '17:30', timezone: 'Europe/Skopje', location: { name: 'Hotel Park' } }

let wrapper
async function open(page) {
  const i18n = createI18n({ legacy: false, locale: 'en', messages: { en } })
  wrapper = mount(page, { attachTo: document.body, global: { plugins: [i18n], stubs: { OnboardingFooterLinks: true } } })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  clearOnboarding()
  __resetPublicCatalog()
  h.push.mockReset()
  h.replace.mockReset()
  h.fail = false
  h.cards = [WEDDING, SOON]
})
afterEach(() => wrapper?.unmount())

describe('one open category', () => {
  it('is taken without asking, and leaves no page behind for Back', async () => {
    await open(CategoryPage)
    expect(onboardingStore.selectedCategory).toBe('WEDDING')
    expect(h.replace).toHaveBeenCalledWith({ name: 'EventBasicsPage', params: { lang: 'en' } })
    expect(h.push).not.toHaveBeenCalled()
  })

  it.each([
    ['several are open', [WEDDING, BIRTHDAY]],
    ['the only one still asks for a type', [BIRTHDAY, SOON]],
    ['none is open', [SOON]],
  ])('the page stays when %s', async (_, cards) => {
    h.cards = cards
    await open(CategoryPage)
    expect(h.replace).not.toHaveBeenCalled()
  })

  it('the page stays when the list could not be read, or the remembered category is closed', async () => {
    h.fail = true
    await open(CategoryPage)
    expect(h.replace).not.toHaveBeenCalled()
    wrapper.unmount()

    h.fail = false
    setSelectedCategory('BIRTHDAY')
    await open(CategoryPage)
    expect(h.replace).not.toHaveBeenCalled()
    expect(onboardingStore.selectedCategory).toBe('BIRTHDAY')
  })

  it('an unfinished draft is offered first; "Continue" goes to its own step, once', async () => {
    setSelectedCategory('WEDDING')
    setEventDetails(BASICS)
    await open(CategoryPage)
    expect(h.replace).not.toHaveBeenCalled()
    await wrapper.get('[data-testid="resume-draft"]').trigger('click')
    await flushPromises()
    expect(h.replace).not.toHaveBeenCalled()
    expect(h.push).toHaveBeenCalledTimes(1)
  })

  it('Back from the basics goes home, not to a page that sends you on again', async () => {
    setSelectedCategory('WEDDING')
    await open(BasicsPage)
    await wrapper.get('.back-btn').trigger('click')
    expect(h.push).toHaveBeenCalledWith({ name: 'home', params: { lang: 'en' } })
  })

  it('a card on the category page says what a click does', async () => {
    h.cards = [WEDDING, BIRTHDAY]
    await open(CategoryPage)
    expect(wrapper.get('button.cat .open').text()).toBe(en.eventCategories.choose)
  })
})

describe('the basics', () => {
  it('name what is missing only after "Continue", and bring the field below the header', async () => {
    setSelectedCategory('WEDDING')
    const scroll = vi.fn()
    Element.prototype.scrollIntoView = scroll
    await open(BasicsPage)
    const summary = () => wrapper.get('[data-testid="creation-stepper-summary"]').text()
    expect(wrapper.get('[data-testid="creation-stepper"]').text()).not.toContain('Fill in or fix')

    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(summary()).toContain('Fill in or fix')
    expect(document.activeElement.id).toBe('basics-bride')
    expect(scroll).toHaveBeenCalled()
    expect(document.activeElement.closest('.field').style.scrollMarginTop).toBe('16px')
    delete Element.prototype.scrollIntoView
  })
})

describe('the designs', () => {
  it('"Use this design" opens the editor in one click; "Continue" is there only for a chosen one', async () => {
    setSelectedCategory('WEDDING')
    setEventDetails(BASICS)
    await open(DesignsPage)
    expect(wrapper.find('.header-inner').text()).not.toContain('Continue')
    await wrapper.get('[data-testid="invitation-card-use"]').trigger('click')
    await flushPromises()
    expect(h.push).toHaveBeenCalledTimes(1)
    expect(h.push).toHaveBeenCalledWith({ path: '/en/invitations/coastal-breeze', query: { new: '1', edit: 'true' } })
    expect(wrapper.find('.header-inner').text()).toContain('Continue')
  })
})
