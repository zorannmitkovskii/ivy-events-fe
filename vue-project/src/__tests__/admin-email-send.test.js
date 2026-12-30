import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import en from '@/i18n/locales/en.json'

/** The marketing mail is reviewed before it goes, and goes once (AD-02). */

const service = vi.hoisted(() => ({ getRecipients: vi.fn(), listAll: vi.fn(), previewSend: vi.fn(), send: vi.fn() }))
vi.mock('@/services/emailTemplate.service', () => ({ emailTemplateService: service }))
import { confirmState, settleConfirm } from '@/composables/useConfirm'
const Page = (await import('@/pages/adminDashboard/AdminEmailSendPage.vue')).default

const person = (email, consent = 'CONFIRMED', source = 'newsletter') => ({ email, consent, source, discountCode: null })
const TWELVE = Array.from({ length: 12 }, (_, i) => person(`p${String(i).padStart(2, '0')}@x.test`))
const OTHERS = [person('off@x.test', 'UNSUBSCRIBED', 'contact'), person('code@x.test', 'UNKNOWN', 'legacy_discount_signup')]

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en } })
const BaseModal = { props: ['open', 'title'], emits: ['close'], template: '<div v-if="open" role="dialog"><slot /><slot name="footer" /></div>' }
const at = (wrapper, id) => wrapper.find(`[data-testid="${id}"]`)

async function open() {
  const wrapper = mount(Page, { global: { plugins: [i18n], stubs: { BaseModal, PageHeader: { template: '<div><slot name="actions" /></div>' } } } })
  await flushPromises()
  return wrapper
}
async function reviewed(wrapper) {
  await wrapper.get('#send-template').setValue('t-1')
  await at(wrapper, 'review').trigger('click')
  await flushPromises()
}

beforeEach(() => {
  vi.clearAllMocks()
  service.getRecipients.mockImplementation(async (source) => (source === 'contact' ? [OTHERS[0]] : [...TWELVE, ...OTHERS]))
  service.listAll.mockResolvedValue([{ id: 't-1', name: 'Spring', subject: 'Offer' }, { id: 't-2', name: 'Autumn', subject: 'Leaves' }, { id: 't-3', name: 'Bare', subject: null }])
  service.previewSend.mockImplementation(async ({ emails }) => ({ templateName: 'Spring', subject: 'Offer', html: '<p>Hi</p>', requested: emails.length, recipients: emails, unsubscribed: 0, unconfirmed: 0, duplicates: 0 }))
  service.send.mockResolvedValue({ queued: 10, alreadyQueued: 0 })
})

describe('who is selected', () => {
  it('the box in the header takes this page; all pages is a choice of its own', async () => {
    const wrapper = await open()
    await at(wrapper, 'select-page').trigger('change')
    expect(at(wrapper, 'scope').text()).toContain('10 of 12 allowed')

    await at(wrapper, 'select-all').trigger('click')
    expect(at(wrapper, 'scope').text()).toContain('12 of 12 allowed')
    expect(at(wrapper, 'select-all').exists()).toBe(false)
  })

  it('who did not say yes cannot be picked, and a changed source says who is still picked elsewhere', async () => {
    const wrapper = await open()
    await at(wrapper, 'select-page').trigger('change')
    await at(wrapper, 'source').setValue('contact')
    await flushPromises()

    expect(service.getRecipients).toHaveBeenLastCalledWith('contact')
    expect(wrapper.get('tbody input[type="checkbox"]').attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('Unsubscribed')
    expect(at(wrapper, 'scope').text()).toContain('10 more selected in other lists')
  })
})

describe('the subject (AD-15)', () => {
  const subject = (wrapper) => wrapper.get('#send-subject').element.value
  const choose = async (wrapper, id) => { await wrapper.get('#send-template').setValue(id); await flushPromises() }

  it("follows the template, and never leaves another campaign's behind", async () => {
    const wrapper = await open()
    await at(wrapper, 'select-page').trigger('change')
    await choose(wrapper, 't-1')
    expect(subject(wrapper)).toBe('Offer')
    await choose(wrapper, 't-2')
    expect(subject(wrapper)).toBe('Leaves')
    expect(confirmState.open).toBe(false)

    await choose(wrapper, 't-3')
    expect(subject(wrapper)).toBe('')
    expect(at(wrapper, 'no-subject').exists()).toBe(true)
    expect(at(wrapper, 'review').attributes('disabled')).toBeDefined()

    await wrapper.get('#send-subject').setValue('Mine')
    await at(wrapper, 'review').trigger('click')
    await flushPromises()
    expect(service.previewSend).toHaveBeenCalledWith(expect.objectContaining({ templateId: 't-3', subject: 'Mine' }))
  })

  it("asks before the admin's own subject is replaced", async () => {
    const wrapper = await open()
    await choose(wrapper, 't-1')
    await wrapper.get('#send-subject').setValue('Mine')

    await choose(wrapper, 't-2')
    expect(confirmState.message).toContain('Mine')
    settleConfirm(false)
    await flushPromises()
    expect(subject(wrapper)).toBe('Mine')

    await choose(wrapper, 't-3')
    expect(confirmState.open).toBe(false)
    expect(subject(wrapper)).toBe('Mine')

    await choose(wrapper, 't-1')
    settleConfirm(true)
    await flushPromises()
    expect(subject(wrapper)).toBe('Offer')
  })
})

describe('the last step', () => {
  it('shows the number, the subject and the template, and cancelling sends nothing', async () => {
    const wrapper = await open()
    expect(at(wrapper, 'review').attributes('disabled')).toBeDefined()
    await at(wrapper, 'select-page').trigger('change')
    await reviewed(wrapper)

    const dialog = wrapper.get('[role="dialog"]')
    expect(at(wrapper, 'final-count').text()).toBe('10')
    expect(dialog.text()).toContain('Offer')
    expect(dialog.text()).toContain('Spring')
    expect(dialog.get('iframe').attributes('sandbox')).toBe('')

    await at(wrapper, 'cancel-send').trigger('click')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(service.send).not.toHaveBeenCalled()
  })

  it('a double click asks once; a try after an error keeps the same id', async () => {
    const wrapper = await open()
    await at(wrapper, 'select-page').trigger('change')
    await reviewed(wrapper)
    service.send.mockRejectedValueOnce(new Error('offline'))
    at(wrapper, 'confirm-send').trigger('click')
    at(wrapper, 'confirm-send').trigger('click')
    await flushPromises()
    expect(service.send).toHaveBeenCalledTimes(1)
    expect(wrapper.get('[role="dialog"] [role="alert"]').exists()).toBe(true)

    await at(wrapper, 'confirm-send').trigger('click')
    await flushPromises()
    const [first, second] = service.send.mock.calls.map(([request]) => request.requestId)
    expect(first).toBeTruthy()
    expect(second).toBe(first)
    expect(at(wrapper, 'done').text()).toContain('10 messages are queued')
  })

  it('nobody left to write to: there is nothing to confirm', async () => {
    service.previewSend.mockResolvedValue({ templateName: 'Spring', subject: 'Offer', html: '', requested: 1, recipients: [], unsubscribed: 1, unconfirmed: 0, duplicates: 0 })
    const wrapper = await open()
    await at(wrapper, 'select-page').trigger('change')
    await reviewed(wrapper)
    expect(at(wrapper, 'confirm-send').attributes('disabled')).toBeDefined()
  })
})
