import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import en from '@/i18n/locales/en.json'

/**
 * Production, 20.12: a signed-in host with a saved event chose "Start a new
 * invitation" and the basics opened on the saved event's couple, date and
 * venue. There is no draft on the device to ask about, so starting new must
 * simply start empty.
 */

const route = { params: { lang: 'en' }, query: {} }
vi.mock('vue-router', async () => ({
  ...(await vi.importActual('vue-router')),
  useRoute: () => route,
  useRouter: () => ({ push: vi.fn(), back: vi.fn(), resolve: (to) => ({ href: typeof to === 'string' ? to : to.path }) }),
  RouterLink: { props: ['to'], template: '<a><slot /></a>' },
}))
vi.mock('@/services/auth.service', () => ({ hasRole: () => false, isAuthenticated: () => true, getUsername: () => 'host@ivy.test' }))
vi.mock('@/services/events.service', () => ({
  eventsService: {
    workspace: vi.fn(async () => [{ id: 'ev-1', status: 'DRAFT', categoryType: 'WEDDING', name: 'QA Ана & QA Марко', updatedAt: '2026-12-20T20:00:00' }]),
    create: vi.fn(), updateInvitation: vi.fn(),
  },
}))
vi.mock('@/services/publicCatalog.service', () => ({
  publicCatalogService: {
    eventCategories: async () => ({ data: [{ category: 'WEDDING', order: 1, available: true, featured: true, tint: '', sample: { en: 'Elena & Nikola' }, types: ['WEDDING'] }, { category: 'BIRTHDAY', order: 2, available: true, featured: false, tint: 'rose', sample: { en: 'Mia turns 8' }, types: ['BIRTHDAY_ADULT', 'BIRTHDAY_CHILD'] }] }),
    vendorTypes: async () => ({ data: [] }),
  },
}))

const { onboardingStore, setEventId, setSelectedCategory, setEventDetails, setInvitationName, setInvitationPath } = await import('@/store/onboarding.store')
const { getStartChoice } = await import('@/utils/creationDraft')
const EventCategoryPage = (await import('@/pages/onboarding/EventCategoryPage.vue')).default

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en } })

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  setEventId('ev-1')
  setSelectedCategory('WEDDING')
  setInvitationName('coastal-breeze')
  setInvitationPath('invitations/coastal-breeze')
  setEventDetails({
    brideName: 'QA Ана', groomName: 'QA Марко', title: '', date: '2027-09-18', time: '17:00',
    timezone: 'Europe/Skopje', location: { name: 'QA Ресторан Тест', address: 'Скопје' },
  })
})

describe('"Start a new invitation" with a saved event', () => {
  it('opens the categories with nothing of the saved event', async () => {
    const wrapper = mount(EventCategoryPage, { global: { plugins: [i18n], stubs: { OnboardingFooterLinks: true } }, attachTo: document.body })
    await flushPromises()

    await wrapper.find('[data-testid="start-new"]').trigger('click')
    await flushPromises()

    expect(onboardingStore.eventDetails.brideName).toBe('')
    expect(onboardingStore.eventDetails.date).toBe('')
    expect(onboardingStore.eventDetails.location.name).toBe('')
    expect(onboardingStore.invitationPath).toBe('')
    expect(getStartChoice()).toBe('new')
    // The saved event itself is untouched: still the dashboard's event.
    expect(onboardingStore.eventId).toBe('ev-1')
    expect(wrapper.find('#category-picker').exists()).toBe(true)
    wrapper.unmount()
  })
})
