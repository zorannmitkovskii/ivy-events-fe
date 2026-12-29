import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import en from '@/i18n/locales/en.json'
import mk from '@/i18n/locales/mk.json'
import sq from '@/i18n/locales/sq.json'
import {
  entryPassUrl, internationalPhone, personalInvitationUrl, viberHref, VIBER_LIMIT, whatsappHref,
} from '@/utils/guestMessage'
import { awaitingReply, nextMessageFor, sentByGuest } from '@/utils/guestReplies'
import { TILES_PER_SCREEN, wallScreen } from '@/utils/wallPages'

const links = vi.hoisted(() => ({
  link: vi.fn(), markSent: vi.fn(), remindByEmail: vi.fn(), open: vi.fn(), reply: vi.fn(),
}))
vi.mock('@/services/guestLinks.service', () => ({ guestLinksService: links }))

const SendLinkModal = (await import('@/components/dashboard/guests/SendLinkModal.vue')).default
const RemindModal = (await import('@/components/dashboard/guests/RemindModal.vue')).default
const RsvpForm = (await import('@/components/invitations/shared/RsvpForm.vue')).default
const { usePersonalInvitation } = await import('@/composables/usePersonalInvitation')

const CODE = 'AbCdEfGhIjKlMnOpQrStUv'
const INVITATION = 'https://ivyevents.mk/mk/invitations/coastal?eventId=e-1'

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en, mk, sq } })
const global = { plugins: [i18n], stubs: { teleport: true, Transition: false } }

beforeEach(() => {
  vi.resetAllMocks()
  links.markSent.mockResolvedValue(null)
})

describe('the link in a message', () => {
  it('opens in the guest’s language and keeps what the address already had', () => {
    const url = new URL(personalInvitationUrl(INVITATION, CODE, 'sq'))
    expect(url.pathname).toBe('/sq/invitations/coastal')
    expect(url.searchParams.get('eventId')).toBe('e-1')
    expect(url.searchParams.get('g')).toBe(CODE)
  })

  it('works for an invitation at its own address', () => {
    expect(personalInvitationUrl('https://ana-marko.ivyevents.mk', CODE, 'mk'))
      .toBe(`https://ana-marko.ivyevents.mk/mk?g=${CODE}`)
  })

  it('is nothing without an invitation or a code', () => {
    expect(personalInvitationUrl('', CODE, 'mk')).toBe('')
    expect(personalInvitationUrl(INVITATION, '', 'mk')).toBe('')
    expect(entryPassUrl('', 'mk')).toBe('')
  })

  it.each([
    ['070 111 222', '38970111222'],
    ['+383 44 111 222', '38344111222'],
    ['0041791112233', '41791112233'],
    ['044 111 222', ''],
    ['', ''],
  ])('reads %s as %s', (typed, expected) => expect(internationalPhone(typed)).toBe(expected))

  it('lets WhatsApp ask whom to send to when there is no number', () => {
    expect(whatsappHref('Hi', 'https://x.mk', '')).toBe('https://wa.me/?text=Hi%0Ahttps%3A%2F%2Fx.mk')
  })

  it('shortens the words for Viber, never the link', () => {
    const url = personalInvitationUrl(INVITATION, CODE, 'mk')
    const text = decodeURIComponent(viberHref('а'.repeat(400), url).split('text=')[1])
    expect(text.length).toBeLessThanOrEqual(VIBER_LIMIT)
    expect(text.endsWith(url)).toBe(true)
  })
})

describe('who still has to answer', () => {
  it('counts a family once, through whoever has an email', () => {
    const guests = [
      { id: '1', status: 'pending', householdKey: 'h', email: '' },
      { id: '2', status: 'pending', householdKey: 'h', email: 'b@x.mk' },
      { id: '3', status: 'confirmed', email: 'c@x.mk' },
      { id: '4', status: 'pending', email: '' },
    ]
    expect(awaitingReply(guests).map((g) => g.id).sort()).toEqual(['2', '4'])
  })

  it('offers the next message that makes sense', () => {
    expect(nextMessageFor({ status: 'pending' }, undefined)).toBe('INVITE')
    expect(nextMessageFor({ status: 'pending' }, { INVITE: {} })).toBe('REMINDER')
    expect(nextMessageFor({ status: 'confirmed' }, { INVITE: {} })).toBe('ENTRY')
    expect(nextMessageFor({ status: 'declined' }, {})).toBeNull()
  })

  it('groups the messages by guest', () => {
    const invite = { guestId: '1', kind: 'INVITE' }
    const reminder = { guestId: '1', kind: 'REMINDER' }
    expect(sentByGuest([invite, reminder])).toEqual({ 1: { INVITE: invite, REMINDER: reminder } })
  })
})

describe('sending one guest their link', () => {
  const guest = { id: 'g-1', name: 'Agim', email: '' }
  const open = async (props = {}) => {
    const wrapper = mount(SendLinkModal, {
      props: { open: true, eventId: 'e-1', guest, invitationUrl: INVITATION, eventName: 'Ana & Marko', ...props },
      global,
    })
    await flushPromises()
    return wrapper
  }

  it('writes the message in the guest’s language', async () => {
    links.link.mockResolvedValue({ code: CODE, name: 'Agim', phone: '070111222', language: 'sq' })
    const wrapper = await open()

    expect(wrapper.find('[data-testid="send-link-message"]').element.value).toContain('Përshëndetje Agim')
    expect(wrapper.find('[data-testid="send-link-url"]').text()).toContain(`/sq/invitations/coastal`)
    expect(wrapper.find('[data-testid="send-whatsapp"]').attributes('href')).toContain('wa.me/38970111222')
    expect(wrapper.find('[data-testid="send-email"]').exists()).toBe(false)
  })

  it('notes how it was sent', async () => {
    links.link.mockResolvedValue({ code: CODE, name: 'Agim', phone: null, language: 'mk' })
    const wrapper = await open({ kind: 'REMINDER' })
    await wrapper.find('[data-testid="send-viber"]').trigger('click')
    await flushPromises()

    expect(links.markSent).toHaveBeenCalledWith('e-1', 'g-1', 'REMINDER', 'VIBER')
    expect(wrapper.emitted('sent')).toHaveLength(1)
  })

  it('sends the entry pass, not the invitation, for the door', async () => {
    links.link.mockResolvedValue({ code: CODE, name: 'Agim', phone: null, language: 'en' })
    const wrapper = await open({ kind: 'ENTRY', invitationUrl: '' })
    expect(wrapper.find('[data-testid="send-link-url"]').text()).toContain(`/en/pass?c=${CODE}`)
  })

  it('says why there is nothing to send', async () => {
    links.link.mockRejectedValue(new Error('Publish first'))
    const wrapper = await open()
    expect(wrapper.find('[data-testid="send-link-error"]').text()).toBeTruthy()
    expect(wrapper.find('[data-testid="send-viber"]').exists()).toBe(false)
  })
})

describe('reminding everybody', () => {
  const guests = [
    { id: '1', name: 'Ana', status: 'pending', email: 'a@x.mk' },
    { id: '2', name: 'Agim', status: 'pending', email: '' },
    { id: '3', name: 'Mia', status: 'confirmed', email: '' },
  ]

  it('emails those with an address and lists the rest to write to by hand', async () => {
    links.remindByEmail.mockResolvedValue({ sent: 1, withoutEmail: 1, recentlyReminded: 2 })
    const wrapper = mount(RemindModal, { props: { open: true, eventId: 'e-1', guests }, global })

    expect(wrapper.findAll('li')).toHaveLength(1)
    await wrapper.find('[data-testid="remind-one"]').trigger('click')
    expect(wrapper.emitted('send')[0][0].id).toBe('2')

    await wrapper.find('[data-testid="remind-email"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="remind-result"]').text()).toBe('Reminders sent: 1. Skipped, already reminded in the last 24 hours: 2.')
  })

  it('has nothing to send once everybody has answered', () => {
    const wrapper = mount(RemindModal, { props: { open: true, eventId: 'e-1', guests: [guests[2]] }, global })
    expect(wrapper.text()).toContain(en.guestLink.remind.everybodyAnswered)
  })
})

describe('answering on a personal link', () => {
  const people = [
    { guestId: 'g-1', name: 'Agim', child: false, status: 'INVITED', dietary: null, allergies: null },
    { guestId: 'g-2', name: 'Drita', child: false, status: 'INVITED', dietary: 'VEGAN', allergies: 'Nuts' },
  ]

  it('asks for no name and no contact, and each person answers for themselves', async () => {
    const send = vi.fn().mockResolvedValue(null)
    const wrapper = mount(RsvpForm, { props: { send, invitedPeople: people }, global })
    expect(wrapper.find('input[value="email"]').exists()).toBe(false)

    await wrapper.find('input[value="accept"]').setValue(true)
    await wrapper.findAll('[data-testid="rsvp-comes"] input')[1].setValue(false)
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(send.mock.calls[0][0].guests).toMatchObject([
      { guestId: 'g-1', attending: true },
      { guestId: 'g-2', attending: false, dietary: 'vegan', allergies: 'Nuts' },
    ])
  })

  it('says it was answered already, and lets a refusal turn into coming', async () => {
    const send = vi.fn().mockResolvedValue(null)
    const wrapper = mount(RsvpForm, {
      props: { send, invitedPeople: [{ ...people[0], status: 'DECLINED' }] }, global,
    })
    expect(wrapper.find('[data-testid="rsvp-already"]').exists()).toBe(true)

    await wrapper.find('input[value="accept"]').setValue(true)
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(send.mock.calls[0][0].guests[0]).toMatchObject({ guestId: 'g-1', attending: true })
  })

  it('separates the invited from the people they bring', async () => {
    links.reply.mockResolvedValue(null)
    const personal = usePersonalInvitation(CODE)
    await personal.reply({
      guests: [
        { guestId: 'g-1', attending: true, fullName: 'Agim', dietary: '', allergies: '' },
        { fullName: 'Luan', isChild: true, dietary: 'vegan', allergies: '' },
      ],
      message: '',
    }, 'sq')

    expect(links.reply).toHaveBeenCalledWith(CODE, {
      people: [{ guestId: 'g-1', attending: true, dietary: null, allergies: null }],
      companions: [{ name: 'Luan', isChild: true, dietary: 'vegan', allergies: null }],
      answers: [],
      note: null,
      language: 'sq',
    })
  })

  it('falls back to the ordinary form when the link was withdrawn', async () => {
    links.open.mockRejectedValue(new Error('403'))
    const personal = usePersonalInvitation(CODE)
    await personal.load()
    expect(personal.invitedPeople.value).toEqual([])
  })
})

describe('the wall', () => {
  const items = (n) => Array.from({ length: n }, (_, id) => ({ id }))

  it('stays still while everything fits', () => {
    expect(wallScreen(items(3), 5)).toHaveLength(3)
  })

  it('shows every item in turn, always on a full screen', () => {
    const all = items(TILES_PER_SCREEN + 3)
    const seen = new Set([0, 1].flatMap((screen) => wallScreen(all, screen).map((i) => i.id)))
    expect(seen.size).toBe(all.length)
    expect(wallScreen(all, 1)).toHaveLength(TILES_PER_SCREEN)
    expect(wallScreen(all, 2)).toEqual(wallScreen(all, 0))
  })
})

it.each([['mk', mk], ['sq', sq], ['en', en]])('nothing in %s offers SMS', (_, messages) => {
  expect(JSON.stringify(messages)).not.toMatch(/\bSMS\b|СМС/)
})
