import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import i18n from '@/i18n'

/** What a vendor offers and how its price is worded (VD-09). */

const api = vi.hoisted(() => ({ list: vi.fn(), add: vi.fn(), change: vi.fn(), archive: vi.fn() }))
vi.mock('@/services/vendorServices.service', async (real) => ({ ...(await real()), vendorServicesService: api }))

const { servicePrice } = await import('@/utils/servicePrice')
const Editor = (await import('@/components/vendor/VendorServicesEditor.vue')).default

beforeEach(() => {
  vi.clearAllMocks()
  i18n.global.locale.value = 'mk'
})

describe('the price of a service', () => {
  const say = (service) => servicePrice({ currency: 'EUR', ...service }, i18n.global.t, 'mk')

  it('is never a zero when there is none to say', () => {
    expect(say({ basis: 'AGREEMENT', price: null })).toBe('По договор')
    expect(say({ basis: 'HOUR', price: null })).toBe('Цена на барање')
  })

  it('names what it is for', () => {
    expect(say({ basis: 'PERSON', price: 25 })).toMatch(/25.*по лице/)
    expect(say({ basis: 'FIXED', price: 25 })).not.toContain('по ')
  })
})

describe('the owner\'s list', () => {
  it('adds a service by agreement without a price, and keeps the archived apart', async () => {
    api.list.mockResolvedValue({ data: [{ id: 'old', name: 'Старо', basis: 'FIXED', price: 5, currency: 'EUR', archived: true }] })
    api.add.mockResolvedValue({ data: [{ id: 'a', name: 'Патување', basis: 'AGREEMENT', currency: 'EUR', archived: false }] })
    const wrapper = mount(Editor, { global: { plugins: [i18n] } })
    await flushPromises()
    expect(wrapper.find('[data-testid="services-empty"]').exists()).toBe(true)
    expect(wrapper.get('.archived').text()).toContain('Старо')

    await wrapper.get('[data-testid="add-service"]').trigger('click')
    await wrapper.get('input[required]').setValue(' Патување ')
    await wrapper.get('select').setValue('AGREEMENT')
    await wrapper.get('[data-testid="service-form"]').trigger('submit')
    await flushPromises()
    expect(api.add.mock.calls[0][0]).toMatchObject({ name: 'Патување', basis: 'AGREEMENT', price: null, pricePublic: false, currency: 'EUR' })
    expect(wrapper.text()).toContain('По договор')
    expect(wrapper.find('[data-testid="service-form"]').exists()).toBe(false)
  })

  it('keeps what was typed when the server says no', async () => {
    api.list.mockResolvedValue({ data: [] })
    api.add.mockRejectedValue(new Error('x'))
    const wrapper = mount(Editor, { global: { plugins: [i18n] } })
    await flushPromises()
    await wrapper.get('[data-testid="add-service"]').trigger('click')
    await wrapper.get('input[required]').setValue('Цел ден')
    await wrapper.get('[data-testid="service-form"]').trigger('submit')
    await flushPromises()
    expect(wrapper.get('input[required]').element.value).toBe('Цел ден')
    expect(wrapper.find('[role="alert"]').exists()).toBe(true)
  })
})
