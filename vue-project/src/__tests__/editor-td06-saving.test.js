import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createRouter, createMemoryHistory } from 'vue-router'
import { defineComponent, h } from 'vue'
import en from '@/i18n/locales/en.json'
import mk from '@/i18n/locales/mk.json'
import sq from '@/i18n/locales/sq.json'

/**
 * TD-06 §4, §7, О1 — saving in the editor without "Save".
 *
 *  - "Add" in the programme / details / story makes the entry at once; its
 *    fields save by themselves 1.5 s after a change; going back without
 *    typing anything deletes the empty entry again.
 *  - The invitation's language changes only from its field in Info: editing
 *    with the screen in another language does not send it.
 *  - A ready-made design's saved look (colours, fonts, opening animation)
 *    comes back after a reload; one without a saved look keeps the design's.
 */

const updateFull = vi.fn()
const createFull = vi.fn()
vi.mock('@/services/eventFull.service', () => ({
  eventFullService: {
    createFull: (...a) => createFull(...a),
    updateFull: (...a) => updateFull(...a),
  },
}))
const agendaApi = {
  list: vi.fn(),
  createItem: vi.fn(),
  updateItem: vi.fn(),
  deleteItem: vi.fn(),
}
vi.mock('@/services/agenda.service.js', () => ({ agendaApi }))
vi.mock('@/services/eventDetails.service.js', () => ({
  eventDetailsService: { listByEvent: async () => [{ id: 'd1', type: 'CHURCH', time: '15:00' }], create: vi.fn(), update: vi.fn(), remove: vi.fn() },
}))
vi.mock('@/services/ourStory.service.js', () => ({
  ourStoryApi: { listWithImages: async () => ({ stories: [{ id: 's1', type: 'HOW_WE_MET', description: 'Наше' }], images: [] }), create: vi.fn(), update: vi.fn(), remove: vi.fn() },
}))
const pageData = vi.fn()
vi.mock('@/services/invitationPage.service', () => ({
  invitationPageService: { getByEventId: (...a) => pageData(...a) },
}))
const eventById = vi.fn()
vi.mock('@/services/events.service', () => ({ eventsService: { getById: (...a) => eventById(...a) } }))
vi.mock('@/services/media.service', () => ({ mediaService: { list: async () => [] } }))
let authed = true
vi.mock('@/services/auth.service', () => ({
  isAuthenticated: () => authed,
  getUsername: () => 'ana',
  getEventId: () => null,
  hasRole: () => false,
}))

const { useWeddingInvitation } = await import('@/composables/useWeddingInvitation')
const { ITEM_AUTOSAVE_MS } = await import('@/composables/invitation/useInvitationItems')
const { setEventId } = await import('@/store/onboarding.store')
const { DESIGN_PRESETS } = await import('@/config/designPresets/index.js')

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en, mk, sq } })
const EVENT = 'ev-td06'

const serverPage = (over = {}) => ({
  event: { coupleNames: { bride: 'Ана', groom: 'Марко' }, eventCategory: 'WEDDING', timezone: 'Europe/Skopje' },
  agenda: [], ourStory: [], weddingDetails: [], ourStoryImages: [], collageImages: [],
  ...over,
})
const saved = () => ({ data: { success: true, data: { event: { id: EVENT }, eventDetails: [], agendas: [], ourStories: [] } } })

async function mountPage(url, design = 'coastal-breeze') {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/:lang/invitations/:design', name: 'weddingInvitation', component: { render: () => null } },
      { path: '/:lang/dashboard', name: 'dashboard.overview', component: { render: () => null } },
    ],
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

const openEditor = (design = 'coastal-breeze') => mountPage(`/en/invitations/${design}?edit=true&eventId=${EVENT}`, design)

beforeEach(() => {
  localStorage.clear()
  setEventId('')
  authed = true
  i18n.global.locale.value = 'en'
  for (const fn of [updateFull, createFull, pageData, eventById, ...Object.values(agendaApi)]) fn.mockReset()
  pageData.mockResolvedValue(serverPage())
  eventById.mockResolvedValue({ lang: 'mk', invitation: null })
  agendaApi.list.mockResolvedValue([{ id: 'a1', type: 'CEREMONY', time: '17:00' }])
  agendaApi.createItem.mockImplementation(async (eventId, payload) => ({ id: 'a-new', ...payload }))
  agendaApi.updateItem.mockImplementation(async (eventId, id, payload) => ({ id, ...payload }))
  agendaApi.deleteItem.mockResolvedValue({})
  updateFull.mockResolvedValue(saved())
})

afterEach(() => { vi.useRealTimers() })

/* ------------------------------------------------------------------ */
/*  A new entry, without "Save"                                        */
/* ------------------------------------------------------------------ */

describe('a new programme entry of an existing event', () => {
  it('is created on "Add", opened, and its change is saved 1.5 s later without any Save', async () => {
    const { inv, wrapper } = await openEditor()
    inv.selectSection('agendaList')
    const row = await inv.addListItem('agenda')
    expect(agendaApi.createItem).toHaveBeenCalledTimes(1)
    expect(row.id).toBe('a-new')
    expect(inv.activeModal.value).toBe('agendaItem')
    expect(inv.editingItem.value.id).toBe('a-new')

    vi.useFakeTimers()
    inv.changeListItem('agenda', { id: 'a-new', type: 'DINNER', time: '19:00' })
    inv.changeListItem('agenda', { id: 'a-new', type: 'DINNER', time: '19:30' })
    await vi.advanceTimersByTimeAsync(ITEM_AUTOSAVE_MS - 100)
    expect(agendaApi.updateItem).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(200)
    vi.useRealTimers()
    await flushPromises()
    // One write, with the last value.
    expect(agendaApi.updateItem).toHaveBeenCalledTimes(1)
    expect(agendaApi.updateItem.mock.calls[0].slice(1)).toEqual(['a-new', expect.objectContaining({ type: 'DINNER', time: '19:30' })])

    // Back: the entry stays.
    await inv.closeListItem()
    expect(agendaApi.deleteItem).not.toHaveBeenCalled()
    expect(inv.activeModal.value).toBe('agendaList')
    wrapper.unmount()
  })

  it('a change still waiting is written at once on Back (not lost)', async () => {
    const { inv, wrapper } = await openEditor()
    inv.selectSection('agendaList')
    await inv.addListItem('agenda')
    inv.changeListItem('agenda', { id: 'a-new', type: 'DINNER', time: '20:00' })
    await inv.closeListItem()
    expect(agendaApi.updateItem).toHaveBeenCalledTimes(1)
    expect(agendaApi.updateItem.mock.calls[0][2]).toMatchObject({ time: '20:00' })
    wrapper.unmount()
  })

  it('left without typing anything: the empty entry is deleted again', async () => {
    const { inv, wrapper } = await openEditor()
    inv.selectSection('agendaList')
    await inv.addListItem('agenda')
    await inv.closeListItem()
    expect(agendaApi.deleteItem).toHaveBeenCalledTimes(1)
    expect(agendaApi.deleteItem.mock.calls[0]).toEqual([EVENT, 'a-new'])
    expect(agendaApi.updateItem).not.toHaveBeenCalled()
    wrapper.unmount()
  })
})

describe('a new entry of a draft without an event', () => {
  it('stays on this device (no server call), and an empty one goes again', async () => {
    authed = false
    const { inv, wrapper } = await mountPage('/en/invitations/coastal-breeze?new=1&edit=true')
    const before = inv.agenda.items.value.length
    const row = await inv.addListItem('agenda')
    expect(agendaApi.createItem).not.toHaveBeenCalled()
    expect(row.id).toMatch(/^_local_/)
    expect(inv.agenda.items.value).toHaveLength(before + 1)
    inv.changeListItem('agenda', { id: row.id, type: 'DINNER', time: '21:00' })
    await inv.closeListItem()
    expect(inv.agenda.items.value.find((x) => x.id === row.id)).toMatchObject({ time: '21:00' })

    const empty = await inv.addListItem('agenda')
    await inv.closeListItem()
    expect(inv.agenda.items.value.find((x) => x.id === empty.id)).toBeUndefined()
    expect(agendaApi.deleteItem).not.toHaveBeenCalled()
    wrapper.unmount()
  })
})

/* ------------------------------------------------------------------ */
/*  The invitation's language                                          */
/* ------------------------------------------------------------------ */

describe("the invitation's language (existing event)", () => {
  it('shows the event language, not the screen one; editing in another screen language does not send it', async () => {
    i18n.global.locale.value = 'sq'
    const { inv, wrapper } = await openEditor()
    expect(inv.invitationLang.value).toBe('mk')
    inv.onInfoChange({ brideName: 'Ема' })
    await inv.onGlobalSave()
    expect(updateFull).toHaveBeenCalledTimes(1)
    const payload = updateFull.mock.calls[0][1]
    expect(payload.brideName).toBe('Ема')
    expect('lang' in payload).toBe(false)
    wrapper.unmount()
  })

  it('is sent when its field is changed, and only then', async () => {
    const { inv, wrapper } = await openEditor()
    inv.setInvitationLang('sq')
    expect(inv.invitationLang.value).toBe('sq')
    expect(inv.dirty.value).toBe(true)
    await inv.onGlobalSave()
    expect(updateFull.mock.calls[0][1].lang).toBe('sq')

    // Saved: a later change of something else does not send it again.
    inv.onInfoChange({ brideName: 'Ема' })
    await inv.onGlobalSave()
    expect('lang' in updateFull.mock.calls[1][1]).toBe(false)
    expect(inv.invitationLang.value).toBe('sq')
    wrapper.unmount()
  })

  it('a value outside mk / sq / en is ignored', async () => {
    const { inv, wrapper } = await openEditor()
    inv.setInvitationLang('de')
    expect(inv.invitationLang.value).toBe('mk')
    wrapper.unmount()
  })
})

/* ------------------------------------------------------------------ */
/*  О1: a ready-made design's saved look                               */
/* ------------------------------------------------------------------ */

describe('the saved look of a ready-made design (О1)', () => {
  const THEME = {
    palette: { accent: '#123456', secondary: '#654321' },
    fonts: { heading: "'Playfair Display', serif", body: "'Lato', sans-serif" },
    heroFamily: 'split',
  }

  it('comes back after a reload of an existing event (colours, fonts, opening); layouts stay the design\'s', async () => {
    eventById.mockResolvedValue({
      lang: 'mk',
      invitation: { invitationName: 'persian-wedding', theme: THEME, entry: { type: 'gallery', design: 'classic' } },
    })
    const { inv, wrapper } = await openEditor('persian-wedding')
    expect(inv.palette.accent).toBe('#123456')
    expect(inv.palette.secondary).toBe('#654321')
    expect(inv.fonts.heading).toBe(THEME.fonts.heading)
    expect(inv.entryType.value).toBe('gallery')
    // The section layouts are the builder's only.
    expect(inv.heroFamily.value).not.toBe('split')
    wrapper.unmount()
  })

  it('a draft (no event yet): the look saved on this device comes back after a reload', async () => {
    authed = false
    const first = await mountPage('/en/invitations/elegant-chateau?new=1&edit=true', 'elegant-chateau')
    Object.assign(first.inv.palette, { accent: '#0a0b0c' })
    first.inv.saveThemeToDraft()
    first.wrapper.unmount()

    const again = await mountPage('/en/invitations/elegant-chateau?new=1&edit=true', 'elegant-chateau')
    expect(again.inv.palette.accent).toBe('#0a0b0c')
    again.wrapper.unmount()
  })

  it('without a saved look the design keeps its own (unchanged invitations)', async () => {
    const plain = await openEditor('persian-wedding')
    const own = { ...plain.inv.palette }
    const ownFonts = { ...plain.inv.fonts }
    plain.wrapper.unmount()
    expect(own.accent).toBeTruthy()
    eventById.mockResolvedValue({ lang: 'mk', invitation: { invitationName: 'persian-wedding' } })
    const again = await openEditor('persian-wedding')
    expect({ ...again.inv.palette }).toEqual(own)
    expect({ ...again.inv.fonts }).toEqual(ownFonts)
    again.wrapper.unmount()
  })

  it('a guest sees the look saved with this design; the public page names the design', async () => {
    pageData.mockResolvedValue(serverPage({ invitationName: 'persian-wedding', theme: THEME }))
    const { inv, wrapper } = await mountPage(`/mk/invitations/persian-wedding?eventId=${EVENT}`, 'persian-wedding')
    expect(inv.palette.accent).toBe('#123456')
    wrapper.unmount()
  })

  it('a guest never sees a look that was saved with another design', async () => {
    pageData.mockResolvedValue(serverPage({ invitationName: 'coastal-breeze', theme: THEME }))
    const { inv, wrapper } = await mountPage(`/mk/invitations/persian-wedding?eventId=${EVENT}`, 'persian-wedding')
    expect(inv.palette.accent).not.toBe('#123456')
    wrapper.unmount()
  })

  it('a look saved with another design does not dress this one', async () => {
    eventById.mockResolvedValue({ lang: 'mk', invitation: { invitationName: 'coastal-breeze', theme: THEME } })
    const { inv, wrapper } = await openEditor('persian-wedding')
    expect(inv.palette.accent).not.toBe('#123456')
    wrapper.unmount()
  })
})
