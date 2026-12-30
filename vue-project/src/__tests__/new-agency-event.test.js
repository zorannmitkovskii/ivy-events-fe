import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { ref } from 'vue'
import mk from '@/i18n/locales/mk.json'

const push = vi.fn()
const create = vi.fn()
const openEvent = vi.fn()
const selectEvent = vi.fn()
const team = vi.fn()
const owner = ref(true)
const creates = ref(true)
const crm = { win: vi.fn(), connectableEvents: vi.fn() }

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { lang: 'mk' }, query: {} }),
  useRouter: () => ({ push }),
  RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
}))
vi.mock('@/services/crm.service', () => ({ crmService: { win: (...a) => crm.win(...a), connectableEvents: () => crm.connectableEvents() } }))
vi.mock('@/services/events.service', () => ({ eventsService: { create: (...a) => create(...a) } }))
vi.mock('@/services/leadOrganizer.service', () => ({ leadOrganizerService: { team: () => team() } }))
vi.mock('@/services/auth.service', () => ({ getUserId: () => 'me', getUsername: () => 'ana' }))
vi.mock('@/composables/useAgencyRole', () => ({ useAgencyRole: () => ({ isOwner: owner, mayCreateEvents: creates }) }))
vi.mock('@/composables/useOpenAgencyEvent', () => ({ useOpenAgencyEvent: () => ({ openEvent }) }))
vi.mock('@/services/eventSelection.service', () => ({ selectEvent: (...a) => selectEvent(...a) }))
vi.mock('@/composables/usePublicCatalog', () => ({
  useEventCategories: () => ({
    categories: ref([
      { category: 'WEDDING', available: true, types: ['WEDDING'] },
      { category: 'BIRTHDAY', available: true, types: ['BIRTHDAY_ADULT', 'BIRTHDAY_CHILD'] },
    ]),
    load: vi.fn(),
  }),
}))

import NewAgencyEventDialog from '@/components/agency/NewAgencyEventDialog.vue'

const i18n = createI18n({ legacy: false, locale: 'mk', messages: { mk } })

async function openForm(client = null) {
  const wrapper = mount(NewAgencyEventDialog, {
    props: { open: true, client },
    global: { plugins: [i18n], stubs: { BaseModal: { template: '<div><slot /><slot name="footer" /></div>' } } },
  })
  await flushPromises()
  return wrapper
}

async function fill(wrapper) {
  await wrapper.find('#nae-name').setValue('Марија и Филип')
  await wrapper.find('#nae-type').setValue('WEDDING')
  await wrapper.find('#nae-date').setValue('2099-06-12')
}

const submit = async (wrapper) => {
  await wrapper.find('form').trigger('submit')
  await flushPromises()
}

describe('a client who said yes (AG-40)', () => {
  const client = { id: 'l-1', name: 'Свадба Ристески', eventType: 'BIRTHDAY_CHILD', expectedDate: '2099-06-12', ownerId: 'iv' }
  beforeEach(() => {
    vi.clearAllMocks()
    owner.value = true
    creates.value = true
    team.mockResolvedValue([{ id: 'me', name: 'Ана' }, { id: 'iv', name: 'Ивана' }])
    crm.connectableEvents.mockResolvedValue({ data: [{ id: 'e-7', name: 'Ана и Марко', date: '2099-05-01', couples: true }] })
    crm.win.mockResolvedValue({ data: { id: 'l-1', stage: 'WON', convertedEventId: 'e-9' } })
  })

  it('becomes a new event filled in from what they asked for, in one request', async () => {
    const wrapper = await openForm(client)
    expect(crm.win).not.toHaveBeenCalled()
    await submit(wrapper)

    expect(create).not.toHaveBeenCalled()
    expect(crm.win).toHaveBeenCalledWith('l-1', { event: expect.objectContaining({
      name: 'Свадба Ристески', categoryType: 'BIRTHDAY', typeCode: 'BIRTHDAY_CHILD', date: '2099-06-12', organizerId: 'iv', withInvitation: false,
    }) })
    expect(wrapper.emitted('won')).toHaveLength(1)
    expect(openEvent).toHaveBeenCalledWith(expect.objectContaining({ eventId: 'e-9' }), 'guests')
  })

  it('or is connected to an event already there, marked when it is the couple\'s own', async () => {
    const wrapper = await openForm(client)
    await wrapper.find('input[value="EXISTING"]').setValue()
    await submit(wrapper)
    expect(crm.win).not.toHaveBeenCalled()

    expect(wrapper.find('#nae-event').text()).toContain('настан на двојката')
    await wrapper.find('#nae-event').setValue('e-7')
    await submit(wrapper)
    expect(crm.win).toHaveBeenCalledWith('l-1', { eventId: 'e-7' })
    expect(openEvent).not.toHaveBeenCalled()

    await wrapper.find('[data-testid="nae-invite"]').trigger('click')
    expect(wrapper.emitted('invite')[0]).toEqual([client])
  })

  it('offers a member without the right to new events only the connecting', async () => {
    owner.value = false
    creates.value = false
    const wrapper = await openForm(client)
    expect(wrapper.findAll('input[name="nae-kind"]').map((input) => input.element.value)).toEqual(['EXISTING'])
    expect(wrapper.find('#nae-name').exists()).toBe(false)
  })
})

describe('a new event of the agency (AG-07)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    owner.value = true
    create.mockResolvedValue({ id: 'e-1' })
    team.mockResolvedValue([{ id: 'me', name: 'Ана' }, { id: 'iv', name: 'Ивана' }])
  })

  it('is only the event by default, and opens at its guests', async () => {
    const wrapper = await openForm()
    await fill(wrapper)
    await submit(wrapper)

    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Марија и Филип', categoryType: 'WEDDING', date: '2099-06-12', status: 'DRAFT', withInvitation: false,
    }))
    expect(create.mock.calls[0][0]).not.toHaveProperty('organizerId')
    expect(openEvent).toHaveBeenCalledWith(expect.objectContaining({ eventId: 'e-1' }), 'guests')
    expect(push).not.toHaveBeenCalled()
  })

  it('goes on to the design of the same event when an invitation is wanted', async () => {
    const wrapper = await openForm()
    await wrapper.find('input[value="INVITE"]').setValue()
    await fill(wrapper)
    await submit(wrapper)

    expect(create.mock.calls[0][0].withInvitation).toBe(true)
    expect(selectEvent).toHaveBeenCalledWith(expect.objectContaining({ id: 'e-1', categoryType: 'WEDDING' }))
    expect(push).toHaveBeenCalledWith(expect.objectContaining({ name: 'dashboard.invitations', query: { then: 'edit' } }))
  })

  it('offers an invitation only where there are designs, and planning for every kind', async () => {
    const wrapper = await openForm()
    const values = () => wrapper.findAll('#nae-type option').map((o) => o.element.value).filter(Boolean)
    expect(values()).toContain('CORPORATE')
    expect(values()).not.toContain('GALLERY')
    await wrapper.find('#nae-type').setValue('CORPORATE')

    await wrapper.find('input[value="INVITE"]').setValue()
    await flushPromises()
    expect(values()).toEqual(['WEDDING', 'BIRTHDAY/BIRTHDAY_ADULT', 'BIRTHDAY/BIRTHDAY_CHILD'])
    expect(wrapper.find('#nae-type').element.value).toBe('')
  })

  it('sends the same key again after a failure, and one request per click', async () => {
    create.mockRejectedValueOnce(new Error('network'))
    const wrapper = await openForm()
    await fill(wrapper)
    await submit(wrapper)
    expect(wrapper.find('[role="alert"]').exists()).toBe(true)
    expect(wrapper.find('#nae-name').element.value).toBe('Марија и Филип')

    let answer
    create.mockReturnValueOnce(new Promise((done) => { answer = done }))
    await wrapper.find('form').trigger('submit')
    await wrapper.find('form').trigger('submit')
    answer({ id: 'e-1' })
    await flushPromises()
    expect(create).toHaveBeenCalledTimes(2)
    expect(create.mock.calls[1][0].clientRequestId).toBe(create.mock.calls[0][0].clientRequestId)
    expect(create.mock.calls[0][0].clientRequestId).toBeTruthy()
  })

  it('says what is missing and sends nothing', async () => {
    const wrapper = await openForm()
    await wrapper.find('#nae-date').setValue('2001-01-01')
    await submit(wrapper)
    expect(create).not.toHaveBeenCalled()
    expect(wrapper.findAll('.nae__error')).toHaveLength(3)
  })

  it('lets the owner name the lead, and never asks a member', async () => {
    const wrapper = await openForm()
    await fill(wrapper)
    await wrapper.find('#nae-lead').setValue('iv')
    await submit(wrapper)
    expect(create.mock.calls[0][0].organizerId).toBe('iv')

    owner.value = false
    team.mockClear()
    const member = await openForm()
    expect(member.find('#nae-lead').exists()).toBe(false)
    expect(team).not.toHaveBeenCalled()
  })
})
