import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createRouter, createMemoryHistory } from 'vue-router'
import { defineComponent, h } from 'vue'
import en from '@/i18n/locales/en.json'
import mk from '@/i18n/locales/mk.json'
import sq from '@/i18n/locales/sq.json'

/**
 * QA 24.12: after the stored event stopped standing in for a catalogue
 * example, "Open example" still showed "QA2 Ива & QA2 Петар": the basics kept
 * in this browser (onboarding eventDetails) were laid over the design's demo
 * couple. A plain design address is the design's demo; the editor and the
 * new invitation's preview keep the person's basics.
 */

vi.mock('@/services/eventFull.service', () => ({ eventFullService: { createFull: vi.fn(), updateFull: vi.fn() } }))
vi.mock('@/services/agenda.service.js', () => ({ agendaApi: { list: vi.fn(async () => []), createItem: vi.fn(), updateItem: vi.fn(), deleteItem: vi.fn() } }))
vi.mock('@/services/eventDetails.service.js', () => ({ eventDetailsService: { listByEvent: async () => [], create: vi.fn(), update: vi.fn(), remove: vi.fn() } }))
vi.mock('@/services/ourStory.service.js', () => ({ ourStoryApi: { listWithImages: async () => ({ stories: [], images: [] }), create: vi.fn(), update: vi.fn(), remove: vi.fn() } }))
const pageData = vi.fn()
vi.mock('@/services/invitationPage.service', () => ({ invitationPageService: { getByEventId: (...a) => pageData(...a) } }))
vi.mock('@/services/events.service', () => ({ eventsService: { getById: vi.fn() } }))
vi.mock('@/services/media.service', () => ({ mediaService: { list: async () => [] } }))
vi.mock('@/services/auth.service', () => ({
  isAuthenticated: () => true,
  getUsername: () => 'ana',
  getEventId: () => null,
  hasRole: () => false,
}))

const { useWeddingInvitation } = await import('@/composables/useWeddingInvitation')
const { setEventId, setEventDetails, setSelectedCategory } = await import('@/store/onboarding.store')
const { DESIGN_PRESETS } = await import('@/config/designPresets/index.js')

const i18n = createI18n({ legacy: false, locale: 'mk', messages: { en, mk, sq } })

async function mountPage(url, design = 'persian-wedding') {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:lang/invitations/:design', component: { render: () => null } }],
  })
  await router.push(url)
  let inv
  const Harness = defineComponent({
    setup() {
      inv = useWeddingInvitation(DESIGN_PRESETS[design])
      return () => h('div')
    },
  })
  const wrapper = mount(Harness, { global: { plugins: [i18n, router] } })
  await flushPromises()
  return { inv, wrapper }
}

beforeEach(() => {
  localStorage.clear()
  pageData.mockReset()
  setSelectedCategory('WEDDING')
  setEventId('my-event')
  setEventDetails({
    brideName: 'QA2 Ива', groomName: 'QA2 Петар', title: '',
    date: '2027-09-18', time: '18:00', timezone: 'Europe/Skopje',
    location: { name: 'Сала', address: 'Скопје' },
  })
})

describe('"Open example" with the person\'s own basics kept in this browser', () => {
  it('shows the design\'s demo couple and reads no event', async () => {
    const { inv, wrapper } = await mountPage('/mk/invitations/persian-wedding')
    expect(inv.config.brideName).toBe(DESIGN_PRESETS['persian-wedding'].defaultConfig.brideName)
    expect(inv.config.groomName).toBe(DESIGN_PRESETS['persian-wedding'].defaultConfig.groomName)
    expect(pageData).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('a new invitation in the editor still starts from those basics', async () => {
    const { inv, wrapper } = await mountPage('/mk/invitations/persian-wedding?edit=true&new=1')
    expect(inv.config.brideName).toBe('QA2 Ива')
    expect(inv.config.groomName).toBe('QA2 Петар')
    wrapper.unmount()
  })
})
