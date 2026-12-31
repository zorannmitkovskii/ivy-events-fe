import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import PublicInquiryForm from '@/components/vendor/PublicInquiryForm.vue'
import { __resetPublicCatalog } from '@/composables/usePublicCatalog'
import en from '@/i18n/locales/en.json'

/** The event types a visitor can pick are Ivy's categories, not a hand-kept list of four. */

vi.mock('@/services/publicCatalog.service', () => ({
  publicCatalogService: {
    vendorTypes: vi.fn(),
    eventCategories: () => Promise.resolve({
      success: true,
      data: [
        { category: 'WEDDING', order: 1, available: true },
        { category: 'GRADUATION', order: 4, available: false },
      ],
    }),
  },
}))
const send = vi.hoisted(() => vi.fn())
vi.mock('@/services/vendorWorkspace.service', () => ({ vendorWorkspaceService: { sendInquiry: vi.fn(), sendPublicInquiry: send } }))

beforeEach(() => __resetPublicCatalog())

describe('the inquiry event type', () => {
  it('lists the categories from the catalogue, then "other"', async () => {
    const i18n = createI18n({ legacy: false, locale: 'en', messages: { en } })
    const wrapper = mount(PublicInquiryForm, { props: { slug: 'studio' }, global: { plugins: [i18n] } })
    await flushPromises()

    const labels = wrapper.findAll('select option').map((option) => option.text()).filter(Boolean)
    expect(labels).toEqual(['Weddings', 'Graduations', 'Other event'])
  })
})

describe('asking without a date (VD-13)', () => {
  it('sends the service and the rough time, and keeps what was typed when it fails', async () => {
    send.mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce({})
    const i18n = createI18n({ legacy: false, locale: 'en', messages: { en } })
    const services = [{ id: 's', name: 'Full day', basis: 'AGREEMENT', price: null }]
    const wrapper = mount(PublicInquiryForm, { props: { slug: 'studio', services }, global: { plugins: [i18n] } })
    await flushPromises()
    await wrapper.get('input[autocomplete="name"]').setValue('Ana')
    await wrapper.get('input[type="email"]').setValue('ana@example.com')
    await wrapper.get('input[maxlength="80"]').setValue('Skopje')
    await wrapper.get('textarea').setValue('Hello')
    await wrapper.get('[data-testid="inquiry-service"]').setValue('Full day')
    await wrapper.get('[data-testid="inquiry-flexible"]').setValue(true)
    await wrapper.get('[data-testid="inquiry-period"]').setValue('end of May')
    for (const box of wrapper.findAll('input[type="checkbox"]')) await box.setValue(true)

    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.get('textarea').element.value).toBe('Hello')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(send.mock.lastCall[1]).toMatchObject({ service: 'Full day', period: 'end of May', eventDate: null })
    expect(wrapper.text()).toContain(en.vendorWork.publicForm.notConfirmed)
  })
})
