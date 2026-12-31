import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import en from '@/i18n/locales/en.json'

const crm = vi.hoisted(() => ({
  messageTemplates: vi.fn(), writeMessageTemplate: vi.fn(), publishMessageTemplate: vi.fn(), testMessageTemplate: vi.fn(),
  previewMessage: vi.fn(), sendMessage: vi.fn(),
}))
vi.mock('@/services/crm.service', () => ({ crmService: crm }))
const confirm = vi.hoisted(() => vi.fn())
vi.mock('@/composables/useConfirm', () => ({ confirmDialog: confirm }))

import ClientMessageDialog from '@/components/agency/ClientMessageDialog.vue'
import MessageTemplates from '@/components/agency/MessageTemplates.vue'
import { filled, placesIn } from '@/utils/messageText'

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en } })
const at = (wrapper, id) => wrapper.find(`[data-testid="${id}"]`)
const sheet = (more = {}) => ({ kind: 'INQUIRY', lang: 'en', variables: ['client', 'event', 'agency'], text: { subject: 'Hello {client}', body: 'About {event}' }, own: false, changed: false, publishedAt: null, ...more })
const desk = (one = sheet()) => ({ data: { language: 'en', sheets: [one], examples: { en: { client: 'Mary Example', event: 'Wedding' } } } })

beforeEach(() => {
  vi.resetAllMocks()
  crm.messageTemplates.mockResolvedValue(desk())
  crm.previewMessage.mockResolvedValue({ data: { to: 'mira@client.test', lang: 'en', subject: 'Offer', body: 'Total {total}', missing: ['total'] } })
  crm.sendMessage.mockResolvedValue(null)
})

it('finds and fills the places, and leaves those it knows nothing about', () => {
  expect(placesIn('{client} {client} {total} {X}')).toEqual(['client', 'total'])
  expect(filled('{client}: {total}', { client: 'Ana' })).toBe('Ana: {total}')
})

describe('the templates of an agency (AG-116)', () => {
  const open = async () => {
    const wrapper = mount(MessageTemplates, { global: { plugins: [i18n] } })
    await flushPromises()
    return wrapper
  }

  it('shows an example with invented data and refuses a place the message does not have', async () => {
    const wrapper = await open()
    expect(at(wrapper, 'example-subject').text()).toBe('Hello Mary Example')

    await at(wrapper, 'template-body').setValue('Costs {total}')
    expect(at(wrapper, 'template-unknown').text()).toContain('total')
    expect(at(wrapper, 'template-save').attributes('disabled')).toBeDefined()
    expect(at(wrapper, 'template-publish').attributes('disabled')).toBeDefined()
  })

  it('saves a draft on its own, and publishes only when that is confirmed', async () => {
    const wrapper = await open()
    await at(wrapper, 'template-subject').setValue('Dear {client}')
    crm.writeMessageTemplate.mockResolvedValue(desk(sheet({ own: true, changed: true, text: { subject: 'Dear {client}', body: 'About {event}' } })))
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(crm.writeMessageTemplate).toHaveBeenCalledWith('INQUIRY', 'en', { subject: 'Dear {client}', body: 'About {event}' })
    expect(at(wrapper, 'template-state').text()).toContain('Draft')
    expect(crm.publishMessageTemplate).not.toHaveBeenCalled()

    confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true)
    crm.publishMessageTemplate.mockResolvedValue(desk(sheet({ own: true, publishedAt: '2026-12-31T10:00:00Z' })))
    await at(wrapper, 'template-publish').trigger('click')
    await flushPromises()
    expect(crm.publishMessageTemplate).not.toHaveBeenCalled()
    await at(wrapper, 'template-publish').trigger('click')
    await flushPromises()
    expect(at(wrapper, 'template-state').text()).toContain('Your text is used')
  })
})

describe('a message to a client', () => {
  const stubs = { BaseModal: { props: ['open'], template: '<div v-if="open"><slot /></div>' } }
  const open = async (lead = {}) => {
    const wrapper = mount(ClientMessageDialog, { props: { lead: { id: 'l-1', name: 'Mira', stage: 'PROPOSAL', contactEmail: 'mira@client.test', ...lead }, language: 'en' }, global: { plugins: [i18n], stubs } })
    await flushPromises()
    return wrapper
  }

  it('is not sent while something is missing, and says what', async () => {
    const wrapper = await open()
    expect(crm.previewMessage).toHaveBeenCalledWith('l-1', { kind: 'OFFER', lang: 'en' })
    expect(at(wrapper, 'message-missing').text()).toContain('Total')
    expect(at(wrapper, 'message-send').attributes('disabled')).toBeDefined()

    await at(wrapper, 'message-body').setValue('Total 500 EUR')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(crm.sendMessage).toHaveBeenCalledWith('l-1', { kind: 'OFFER', lang: 'en', subject: 'Offer', body: 'Total 500 EUR' })
    expect(at(wrapper, 'message-sent').exists()).toBe(true)
    expect(at(wrapper, 'message-send').attributes('disabled')).toBeDefined()
  })

  it('says that there is nowhere to send it', async () => {
    crm.previewMessage.mockResolvedValue({ data: { to: null, lang: 'en', subject: 'Hello', body: 'Text', missing: [] } })
    const wrapper = await open({ contactEmail: null })
    expect(at(wrapper, 'message-no-mail').exists()).toBe(true)
    expect(at(wrapper, 'message-send').attributes('disabled')).toBeDefined()
  })
})
