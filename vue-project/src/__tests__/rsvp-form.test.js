import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import en from '@/i18n/locales/en.json'

/**
 * A guest answering the invitation.
 *
 * <p>Two things used to go wrong: the form thanked the guest before — and
 * regardless of whether — the reply was stored, and the allergies it asked for
 * never left the browser.
 */

const publicApi = vi.hoisted(() => ({ post: vi.fn() }))
vi.mock('@/services/backendApi', () => ({ default: publicApi }))

const RsvpForm = (await import('@/components/invitations/shared/RsvpForm.vue')).default
const { rsvpService } = await import('@/services/rsvp.service')

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en } })

function render(send) {
  return mount(RsvpForm, { props: { send }, global: { plugins: [i18n] } })
}

// "Will you attend?" comes first (TD-07 §11.6); the food questions follow a yes.
async function answer(wrapper, { name = 'Ana Petrova', allergies = 'Walnuts' } = {}) {
  await wrapper.find('input[type="radio"][value="accept"]').setValue(true)
  await wrapper.find('input.field-input[type="text"], input.field-input:not([type])').setValue(name)
  const allergyField = wrapper.findAll('input, textarea').find((el) => el.element.value === '' && el.attributes('placeholder') === en.invitation.allergiesPlaceholder)
  if (allergyField) await allergyField.setValue(allergies)
}

beforeEach(() => vi.clearAllMocks())

describe('sending an RSVP', () => {
  it('thanks the guest only after the reply was stored', async () => {
    let resolve
    const send = vi.fn(() => new Promise((r) => { resolve = r }))
    const wrapper = render(send)
    await answer(wrapper)

    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.text()).not.toContain(en.invitation.rsvpSuccess)

    resolve()
    await flushPromises()
    expect(wrapper.text()).toContain(en.invitation.rsvpSuccess)
  })

  it('says it failed, and keeps what was typed, when the server refuses', async () => {
    const send = vi.fn().mockRejectedValue({ status: 500 })
    const wrapper = render(send)
    await answer(wrapper, { name: 'Ana Petrova' })

    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain(en.invitation.rsvpError)
    expect(wrapper.text()).not.toContain(en.invitation.rsvpSuccess)
    expect(wrapper.find('.submit-message--error').exists()).toBe(true)
    const nameInput = wrapper.findAll('input').find((el) => el.element.value === 'Ana Petrova')
    expect(nameInput).toBeTruthy()
  })

  it('says to wait when the network has sent too many replies', async () => {
    const wrapper = render(vi.fn().mockRejectedValue({ response: { status: 429 } }))
    await answer(wrapper)

    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain(en.invitation.rsvpTooMany)
  })

  it('hands each guest\'s allergies to the sender', async () => {
    const send = vi.fn().mockResolvedValue()
    const wrapper = render(send)
    await answer(wrapper, { allergies: 'Walnuts' })

    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(send.mock.calls[0][0].guests[0]).toMatchObject({ fullName: 'Ana Petrova', allergies: 'Walnuts' })
  })
})

describe('a short reply (28.12)', () => {
  const pick = (w, value) => w.find(`input[type="radio"][value="${value}"]`).setValue(true)

  it('asks only whether they come; the rest follows the answer', async () => {
    const w = render(vi.fn())
    expect(w.find('input[type="text"]').exists()).toBe(false)
    expect(w.find('textarea').exists()).toBe(false)
    await pick(w, 'accept')
    await w.find('.add-guest-btn').trigger('click')
    expect(w.findAll('.guest-card')).toHaveLength(2)
    await pick(w, 'decline')
    expect(w.findAll('.guest-card')).toHaveLength(1)
    expect(w.find('select').exists()).toBe(false)
    expect(w.find('textarea').exists()).toBe(true)
  })

  it('sends once for two quick presses, and again only after a change', async () => {
    let resolve
    const send = vi.fn(() => new Promise((r) => { resolve = r }))
    const w = render(send)
    await answer(w)
    w.find('form').trigger('submit')
    w.find('form').trigger('submit')
    expect(send).toHaveBeenCalledTimes(1)
    resolve()
    await flushPromises()
    await w.find('form').trigger('submit')
    expect(send).toHaveBeenCalledTimes(1)
    await w.find('textarea').setValue('See you there')
    await w.find('form').trigger('submit')
    expect(send).toHaveBeenCalledTimes(2)
  })

  it('asks for a phone only when the couple wants to reach guests by phone', async () => {
    const send = vi.fn().mockResolvedValue()
    const w = mount(RsvpForm, { props: { send, contactMethod: 'phone' }, global: { plugins: [i18n] } })
    await answer(w)
    expect(w.find('input[type="radio"][value="email"]').exists()).toBe(false)
    await w.find('input[type="tel"]').setValue('070 111 222')
    await w.find('form').trigger('submit')
    expect(send.mock.calls[0][0]).toMatchObject({ notificationType: 'phone', phone: '070 111 222', email: '' })
  })
})

describe('the RSVP request', () => {
  it('carries each guest\'s allergies to the server', async () => {
    publicApi.post.mockResolvedValue({ data: {} })

    await rsvpService.submitRsvp('e-1', {
      attendance: 'accept',
      guests: [
        { fullName: 'Ana Petrova', isChild: false, dietary: '', allergies: ' Walnuts ' },
        { fullName: 'Marko Petrov', isChild: false, dietary: '', allergies: '' },
      ],
    })

    const payload = publicApi.post.mock.calls[0][1]
    expect(payload.guests).toEqual([
      { name: 'Ana Petrova', isChild: false, dietary: null, allergies: 'Walnuts' },
      { name: 'Marko Petrov', isChild: false, dietary: null, allergies: null },
    ])
    expect(payload.inviteStatus).toBe('CONFIRMED')
  })

  it('lets a failed request reach the form', async () => {
    publicApi.post.mockRejectedValue({ status: 500 })

    await expect(rsvpService.submitRsvp('e-1', { attendance: 'accept', guests: [{ fullName: 'Ana' }] }))
      .rejects.toMatchObject({ status: 500 })
  })
})

describe('an invitation that does not take replies (production, 20.12)', () => {
  it('says so up front and offers no send', () => {
    const wrapper = mount(RsvpForm, { props: { send: vi.fn(), eventInactive: true, notice: en.invitation.rsvpClosed }, global: { plugins: [i18n] } })
    expect(wrapper.find('[data-testid="rsvp-closed"]').text()).toBe(en.invitation.rsvpClosed)
    expect(wrapper.find('button[type="submit"]').attributes('disabled')).toBeDefined()
  })

  it('a 422 from the server is "not taking replies", not "check your connection"', async () => {
    const wrapper = render(vi.fn().mockRejectedValue({ status: 422 }))
    await answer(wrapper)
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.text()).toContain(en.invitation.rsvpClosed)
    expect(wrapper.text()).not.toContain(en.invitation.rsvpError)
  })

  it('the e-mail example is in the page language', async () => {
    const mkI18n = createI18n({ legacy: false, locale: 'mk', messages: { mk: (await import('@/i18n/locales/mk.json')).default } })
    const wrapper = mount(RsvpForm, { props: { send: vi.fn() }, global: { plugins: [mkI18n] } })
    await wrapper.find('input[type="radio"][value="accept"]').setValue(true)
    await wrapper.find('input[type="radio"][value="email"]').setValue(true)
    expect(wrapper.find('input[type="email"]').attributes('placeholder')).toBe('ваш@email.com')
  })
})
