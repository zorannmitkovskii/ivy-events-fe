import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import { reactive } from 'vue'
import i18n from '@/i18n'
import mk from '@/i18n/locales/mk.json'
import sq from '@/i18n/locales/sq.json'
import en from '@/i18n/locales/en.json'

/**
 * TD-06 §6 / §8 — the dashboard's ways into the invitation editor.
 *
 * "Уреди покана" leads into the editor of the event's invitation (with its id,
 * in the screen's language), the design picker only while there is none. The
 * menu's Programme / Story / Details pages show the invitation's content with
 * no edit controls, and "Уреди во поканата" opens the editor at that section.
 * The settings keep only what is not in the invitation.
 */
const h = vi.hoisted(() => ({ getById: vi.fn(), agendas: vi.fn(), stories: vi.fn(), details: vi.fn() }))
vi.mock('@/services/events.service', () => ({ eventsService: { getById: h.getById, update: vi.fn() } }))
vi.mock('@/services/agenda.service.js', () => ({ agendaApi: { list: h.agendas } }))
vi.mock('@/services/ourStory.service.js', () => ({ ourStoryApi: { listWithImages: h.stories } }))
vi.mock('@/services/eventDetails.service', () => ({ eventDetailsService: { listByEvent: h.details } }))
vi.mock('@/store/onboarding.store', () => ({
  onboardingStore: reactive({ eventId: 'ev-1', selectedCategory: 'WEDDING', invitationName: 't-coastal' }),
  setSelectedCategory: vi.fn(),
}))

const { onboardingStore } = await import('@/store/onboarding.store')
const { designOfInvitation, designOfEvent, invitationEditorRoute } = await import('@/utils/invitationEditorLink')
const { EDITOR_SECTION_LINKS } = await import('@/composables/invitation/useInvitationEditor')
const SetupChecklist = (await import('@/components/dashboard/overview/SetupChecklist.vue')).default
const AgendaPage = (await import('@/pages/dashboard/AgendaPage.vue')).default
const OurStoryPage = (await import('@/pages/dashboard/OurStoryPage.vue')).default
const WeddingDetailsPage = (await import('@/pages/dashboard/WeddingDetailsPage.vue')).default
const EventSettingsPage = (await import('@/pages/dashboard/EventSettingsPage.vue')).default

const page = { template: '<i/>' }
const router = createRouter({ history: createMemoryHistory(), routes: [
  { path: '/:lang/dashboard/events/invitations', name: 'dashboard.invitations', component: page },
  ...['settings', 'guests', 'packages', 'invitation-links'].map((p) => ({ path: `/:lang/dashboard/events/${p}`, name: `dashboard.${p}`, component: page })),
  { path: '/:lang/dashboard/:rest(.*)*', name: 'dash', component: page },
  { path: '/:lang/:rest(.*)*', component: page },
] })

const stubs = { EventTransferCard: true, EventAddressSection: true, TaskMailSetting: true, AuthLocationInput: true, DateInput: true }
async function render(component, props) {
  const wrapper = mount(component, { props, global: { plugins: [i18n, router], stubs } })
  await flushPromises()
  return wrapper
}

const WITH_INVITATION = {
  id: 'ev-1', name: 'Ана & Марко', categoryType: 'WEDDING', lang: 'sq', date: '2027-06-12',
  location: { name: 'Охрид', addressLine: '' }, invitation: { invitationName: 'invitations/coastal-breeze' },
}

beforeEach(async () => {
  i18n.global.locale.value = 'mk'
  onboardingStore.eventId = 'ev-1'
  h.getById.mockReset().mockResolvedValue(WITH_INVITATION)
  h.agendas.mockReset().mockResolvedValue([
    { id: 'a-2', type: 'RECEPTION', time: '20:00', visibility: 'PUBLIC', sortOrder: 2 },
    { id: 'a-1', type: 'CHURCH', time: '17:00', visibility: 'PUBLIC', sortOrder: 1 },
    { _localId: '_local_x', _example: true, type: 'CEREMONY', time: '16:00' },
  ])
  h.stories.mockReset().mockResolvedValue({ stories: [{ id: 's-1', title: 'Првата средба', description: 'Во Охрид.' }], images: ['/img/1.png'] })
  h.details.mockReset().mockResolvedValue([{ id: 'd-1', type: 'CEREMONY', date: '2027-06-12', time: '17:00:00' }])
  await router.push('/mk/dashboard/events/overview')
})

describe('links into the editor', () => {
  it('know the design from the saved name or the invitation address', () => {
    expect(designOfInvitation('invitations/coastal-breeze')).toBe('coastal-breeze')
    expect(designOfInvitation('/invitations/persian-wedding')).toBe('persian-wedding')
    expect(designOfInvitation('editorial')).toBe('editorial')
    expect(designOfInvitation('')).toBe('')
    expect(designOfEvent({ invitation: { invitationUrl: 'https://x.mk/sq/invitations/editorial?eventId=1' } })).toBe('editorial')
    expect(designOfEvent({ invitation: null })).toBe('')
  })

  it('always carry the event and may name a section', () => {
    expect(invitationEditorRoute({ lang: 'sq', design: 'coastal-breeze', eventId: 'ev-1', section: 'story' }))
      .toEqual({ path: '/sq/invitations/coastal-breeze', query: { edit: 'true', eventId: 'ev-1', section: 'story' } })
    expect(invitationEditorRoute({ lang: 'mk', design: 'editorial', eventId: 'ev-1' }).query).toEqual({ edit: 'true', eventId: 'ev-1' })
  })

  it('name the editor sections the dashboard links to', () => {
    expect(Object.keys(EDITOR_SECTION_LINKS)).toEqual(['info', 'company', 'school', 'hero', 'entry', 'details', 'agendaList', 'story', 'storyPhotos', 'collage', 'rsvp', 'look'])
    expect(EDITOR_SECTION_LINKS.story).toBe('ourStoryList')
    expect(EDITOR_SECTION_LINKS.storyPhotos).toBe('ourStoryImages')
  })
})

describe('the setup checklist', () => {
  it('sends the date to the invitation (Info) once there is one', async () => {
    const wrapper = await render(SetupChecklist, { hasDesign: true, hasDate: false })
    expect(wrapper.get('[data-testid="setup-date"] a').attributes('href'))
      .toBe('/mk/invitations/coastal-breeze?edit=true&eventId=ev-1&section=info')
  })

  it('sends the design step to the picker while there is no invitation', async () => {
    h.getById.mockResolvedValue({ id: 'ev-1', invitation: null })
    const wrapper = await render(SetupChecklist, { hasDesign: false, hasDate: false })
    expect(wrapper.get('[data-testid="setup-design"] a').attributes('href')).toBe('/mk/dashboard/events/invitations')
  })
})

describe('the menu pages show the invitation, read only', () => {
  it('the programme: in order, without the editor examples, no buttons, a link to section=agendaList', async () => {
    const wrapper = await render(AgendaPage)
    expect(wrapper.get('h1').text()).toBe('Програма')
    expect(wrapper.findAll('[data-testid="agenda-row"]').map((r) => r.find('.programme__time').text())).toEqual(['17:00', '20:00'])
    expect(wrapper.findAll('button')).toHaveLength(0)
    expect(wrapper.find('input, select, textarea').exists()).toBe(false)
    const edit = wrapper.get('[data-testid="edit-in-invitation"]')
    expect(edit.text()).toBe('Уреди во поканата')
    expect(edit.attributes('href')).toBe('/mk/invitations/coastal-breeze?edit=true&eventId=ev-1&section=agendaList')
  })

  it('the story: its chapters and photos, a link to section=story', async () => {
    const wrapper = await render(OurStoryPage)
    expect(wrapper.get('[data-testid="story-row"]').text()).toContain('Првата средба')
    expect(wrapper.findAll('[data-testid="story-photos"] img')).toHaveLength(1)
    expect(wrapper.findAll('button')).toHaveLength(0)
    expect(wrapper.get('[data-testid="edit-in-invitation"]').attributes('href')).toContain('section=story')
  })

  it('the event details: named "Детали за настанот", a link to section=details', async () => {
    const wrapper = await render(WeddingDetailsPage)
    expect(wrapper.get('h1').text()).toBe('Детали за настанот')
    expect(wrapper.get('[data-testid="details-row"]').text()).toContain('17:00')
    expect(wrapper.findAll('button')).toHaveLength(0)
    expect(wrapper.find('input[type="file"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="edit-in-invitation"]').attributes('href')).toContain('section=details')
  })

  it('without an invitation the link goes to the choice of design', async () => {
    h.getById.mockResolvedValue({ id: 'ev-1', invitation: null })
    const wrapper = await render(AgendaPage)
    expect(wrapper.get('[data-testid="edit-in-invitation"]').attributes('href')).toBe('/mk/dashboard/events/invitations?from=dashboard')
  })
})

describe('the event settings', () => {
  it('have no invitation tabs and show the names, date and place read only', async () => {
    const wrapper = await render(EventSettingsPage)
    expect(wrapper.find('.tabs-bar').exists()).toBe(false)
    for (const label of ['Агенда', 'Програма', 'Нашата приказна', 'Колаж фотографии', 'Детали за свадба']) {
      expect(wrapper.findAll('button').some((b) => b.text() === label)).toBe(false)
    }
    expect(wrapper.find('#s-name').exists()).toBe(false)
    expect(wrapper.get('[data-testid="settings-location"]').text()).toBe('Охрид')
    expect(wrapper.get('[data-testid="settings-readonly"]').text()).toContain('Shqip')
    // Nothing to save on this card: it is all the invitation's.
    expect(wrapper.findAll('button').some((b) => b.text() === mk.settings.save)).toBe(false)
    await wrapper.get('[data-testid="settings-edit-in-invitation"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/mk/invitations/coastal-breeze?edit=true&eventId=ev-1&section=info')
  })

  it('keep the details editable for an event without an invitation', async () => {
    h.getById.mockResolvedValue({ ...WITH_INVITATION, invitation: null })
    const wrapper = await render(EventSettingsPage)
    expect(wrapper.find('#s-name').exists()).toBe(true)
    expect(wrapper.find('#s-lang').exists()).toBe(true)
    expect(wrapper.find('[data-testid="settings-readonly"]').exists()).toBe(false)
  })
})

describe('names (TD-06 §8)', () => {
  it('are the same everywhere, in every language', () => {
    expect([mk.agenda.title, mk.sidebar.agenda, mk.editSection.controls.agendaList]).toEqual(['Програма', 'Програма', 'Програма'])
    expect([sq.agenda.title, sq.sidebar.agenda, sq.editSection.controls.agendaList]).toEqual(['Programi', 'Programi', 'Programi'])
    expect([en.agenda.title, en.sidebar.agenda, en.editSection.controls.agendaList]).toEqual(['Programme', 'Programme', 'Programme'])
    expect([mk.weddingDetails.title, mk.editSection.controls.details]).toEqual(['Детали за настанот', 'Детали за настанот'])
    expect([sq.weddingDetails.title, sq.editSection.controls.details]).toEqual(['Detajet e eventit', 'Detajet e eventit'])
    expect([en.weddingDetails.title, en.editSection.controls.details]).toEqual(['Event details', 'Event details'])
    expect([mk.overview.editInvitation, mk.editSection.customize, mk.editSection.previewAsGuest]).toEqual(['Уреди покана', 'Уреди', 'Прегледај како гостин'])
    for (const locale of [mk, sq, en]) {
      expect(locale.settings.tabs).toBeUndefined()
      expect(locale.settings.showAgenda).toBeUndefined()
      expect(locale.editSection.previewAsGuest).toBe(locale.publishStep.preview)
    }
  })
})
