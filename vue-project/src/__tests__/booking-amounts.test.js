import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import i18n from '@/i18n'

const m = vi.hoisted(() => ({ amounts: { of: vi.fn(), follow: vi.fn(), ask: vi.fn(), accept: vi.fn(), decline: vi.fn() } }))
vi.mock('@/services/bookingAmounts.service', () => ({ bookingAmountsService: m.amounts }))

import BookingAmounts from '@/components/deals/BookingAmounts.vue'

/** From 80 to 90 portions, for both sides (VD-40). */
const amount = (more = {}) => ({ id: 'a-1', quoteItemId: 'q-1', name: 'Мени А', unit: 'порции', quantity: 80, unitPrice: 950, currency: 'MKD', changeUntil: '2028-06-01T10:00:00Z', closed: false, version: 1, changes: [], ...more })
const change = (more = {}) => ({ id: 'c-1', wasQuantity: 80, quantity: 90, difference: 9500, afterDeadline: false, note: null, askedBySide: 'CLIENT', status: 'ASKED', decisionNote: null, ...more })
const view = (amounts, lines = []) => ({ data: { deliveryAt: null, place: null, amounts, lines, suggestedUntil: null } })
const show = async (side) => {
  const wrapper = mount(BookingAmounts, { props: { bookingId: 'b-1', side }, global: { plugins: [i18n] } })
  await flushPromises()
  return wrapper
}

describe('BookingAmounts', () => {
  beforeEach(() => { vi.clearAllMocks(); i18n.global.locale.value = 'mk' })

  it('says the difference in money before the client asks', async () => {
    m.amounts.of.mockResolvedValue(view([amount()]))
    m.amounts.ask.mockResolvedValue(view([amount({ changes: [change()] })]))
    const wrapper = await show('client')
    expect(wrapper.find('[data-testid="amounts-edit"]').exists()).toBe(false)
    await wrapper.find('[data-testid="amount-ask"]').trigger('click')
    await wrapper.find('[data-testid="amount-new"]').setValue('90')
    expect(wrapper.find('[data-testid="amount-difference"]').text()).toMatch(/\+9[.\s]?500/)
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(m.amounts.ask).toHaveBeenCalledWith('b-1', 'a-1', { quantity: 90, note: null })
    expect(wrapper.find('[data-testid="amount-open"]').text()).toContain('80')
    expect(wrapper.find('[data-testid="amount-accept"]').exists()).toBe(false)
  })

  it('asks the vendor for a decision in words after the deadline', async () => {
    m.amounts.of.mockResolvedValue(view([amount({ closed: true, changes: [change({ afterDeadline: true })] })], [{ quoteItemId: 'q-1', name: 'Мени А', unit: 'порции', quantity: 80 }]))
    m.amounts.accept.mockResolvedValue(view([amount({ quantity: 90, version: 2 })]))
    const wrapper = await show('vendor')
    expect(wrapper.find('[data-testid="amount-accept"]').attributes('disabled')).toBeDefined()
    await wrapper.find('[data-testid="amount-words"]').setValue('Може')
    await wrapper.find('[data-testid="amount-accept"]').trigger('click')
    await flushPromises()
    expect(m.amounts.accept).toHaveBeenCalledWith('b-1', 'a-1', 'Може')
    expect(wrapper.text()).toContain('90')
  })

  it('shows nothing to a client whose numbers are not followed', async () => {
    m.amounts.of.mockResolvedValue(view([]))
    expect((await show('client')).find('[data-testid="booking-amounts"]').exists()).toBe(false)
  })
})
