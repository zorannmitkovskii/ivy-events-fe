import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import en from '@/i18n/locales/en.json'
import mk from '@/i18n/locales/mk.json'
import sq from '@/i18n/locales/sq.json'
import { askedQuestions, optionsFrom } from '@/utils/guestQuestions'
import { setEventPackages } from '@/store/eventPackages.store'

/** The couple's own questions: written in the editor, asked on the reply form. */

vi.mock('@/services/backendApi', () => ({ default: { post: vi.fn().mockResolvedValue({ data: {} }) } }))
const RsvpForm = (await import('@/components/invitations/shared/RsvpForm.vue')).default
const RsvpQuestionsField = (await import('@/components/modals/RsvpQuestionsField.vue')).default
const { rsvpService } = await import('@/services/rsvp.service')
const publicApi = (await import('@/services/backendApi')).default

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en } })
const global = { plugins: [i18n], stubs: { RouterLink: true } }
const TRANSPORT = { id: 'q1', text: 'Do you need transport?', options: ['Yes', 'No'] }
const FROM = { id: 'q2', text: 'Where are you coming from?', options: [] }

beforeEach(() => { vi.clearAllMocks(); setEventPackages('', undefined) })

describe('the reply form', () => {
  async function form(props = {}) {
    const send = vi.fn().mockResolvedValue()
    const wrapper = mount(RsvpForm, { props: { send, customQuestions: [TRANSPORT, FROM, { id: 'q3', text: ' ' }], ...props }, global })
    const own = () => wrapper.findAll('[data-testid="rsvp-own-question"]')
    return { wrapper, send, own }
  }

  it('asks those who come, and sends what they answered', async () => {
    const { wrapper, send, own } = await form()
    expect(own()).toHaveLength(0)
    await wrapper.find('input[value="accept"]').setValue(true)
    expect(own().map((q) => q.find('label').text())).toEqual([TRANSPORT.text, FROM.text])

    await wrapper.find('input.field-input[type="text"]').setValue('Ana')
    await own()[0].find('select').setValue('Yes')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(send.mock.calls[0][0].answers).toEqual([{ id: 'q1', answer: 'Yes' }])
  })

  it('asks nothing of somebody who declines', async () => {
    const { wrapper, send, own } = await form()
    await wrapper.find('input[value="accept"]').setValue(true)
    await own()[0].find('select').setValue('Yes')
    await wrapper.find('input[value="decline"]').setValue(true)
    expect(own()).toHaveLength(0)
    await wrapper.find('input.field-input[type="text"]').setValue('Ana')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(send.mock.calls[0][0].answers).toEqual([])
  })

  it('shows what was answered before on a personal link', async () => {
    const { own } = await form({
      invitedPeople: [{ guestId: 'g1', name: 'Ana', status: 'CONFIRMED' }],
      previousAnswers: [{ id: 'q1', answer: 'No' }],
    })
    expect(own()[0].find('select').element.value).toBe('No')
  })

  it('passes the answers on to the server', async () => {
    await rsvpService.submitRsvp('e1', { attendance: 'accept', guests: [{ fullName: 'Ana' }], answers: [{ id: 'q1', answer: 'Yes' }] })
    expect(publicApi.post.mock.calls[0][1].answers).toEqual([{ id: 'q1', answer: 'Yes' }])
  })
})

describe('the editor', () => {
  it('adds, writes and removes a question', async () => {
    const wrapper = mount(RsvpQuestionsField, { props: { modelValue: [], 'onUpdate:modelValue': (v) => wrapper.setProps({ modelValue: v }) }, global })
    await wrapper.find('[data-testid="rsvp-question-add"]').trigger('click')
    await wrapper.find('input').setValue('Transport?')
    await wrapper.find('textarea').setValue('Yes\nNo\n')
    expect(wrapper.props('modelValue')).toMatchObject([{ text: 'Transport?', options: ['Yes', 'No'] }])
    // The line being started stays in the field.
    expect(wrapper.find('textarea').element.value).toBe('Yes\nNo\n')
    await wrapper.find('.link').trigger('click')
    expect(wrapper.props('modelValue')).toEqual([])
  })

  it('says it is part of a larger package where it is', () => {
    setEventPackages('e1', ['INV_BASIC'], { hasPlanning: false })
    const wrapper = mount(RsvpQuestionsField, { props: { modelValue: [] }, global })
    expect(wrapper.find('[data-testid="rsvp-questions-locked"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="rsvp-question-add"]').exists()).toBe(false)
  })
})

it('reads options one per line and leaves out what is not a question', () => {
  expect(optionsFrom(' Yes \n\nNo\nYes')).toEqual(['Yes', 'No'])
  expect(askedQuestions(undefined)).toEqual([])
  expect(askedQuestions([null, { id: 'a' }, TRANSPORT])).toEqual([TRANSPORT])
})

it('is worded in all three languages', () => {
  const keys = (messages) => Object.keys(messages.editSection.questions)
  expect(keys(mk)).toEqual(keys(en))
  expect(keys(sq)).toEqual(keys(en))
})
