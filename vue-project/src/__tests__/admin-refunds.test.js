import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import i18n from '@/i18n'

const { neededMock, refundMock } = vi.hoisted(() => ({ neededMock: vi.fn(), refundMock: vi.fn() }))
vi.mock('@/services/payments.service', () => ({ paymentsService: { refundsNeeded: neededMock, markRefunded: refundMock } }))
import AdminRefundsPanel from '@/components/admin/AdminRefundsPanel.vue'

const row = { id: 'p-1', reference: 'ab12', providerTransactionRef: 'CP-9', amount: 4999, currency: 'MKD', packageTypes: ['INV_PRO'], eventName: 'Свадба', customerEmail: 'a@ivy.test', paidAt: '2026-12-01T10:00:00' }
const page = (rows) => ({ data: { content: rows, totalElements: rows.length } })

async function show() {
  const wrapper = mount(AdminRefundsPanel, { attachTo: document.body, global: { plugins: [i18n], stubs: { teleport: true, transition: true } } })
  await flushPromises()
  return wrapper
}

beforeEach(() => { i18n.global.locale.value = 'mk'; neededMock.mockReset(); refundMock.mockReset() })

describe('duplicate payments to refund', () => {
  it('records a refund and takes the row off the list', async () => {
    neededMock.mockResolvedValueOnce(page([row])).mockResolvedValueOnce(page([]))
    refundMock.mockResolvedValue({})
    const wrapper = await show()
    expect(wrapper.get('[data-testid="refund-row-ab12"]').text()).toContain('CP-9')

    await wrapper.get('[data-testid="refund-ab12"]').trigger('click')
    await wrapper.get('#refund-providerReference').setValue(' R-7 ')
    await wrapper.get('#refund-note').setValue('двојна уплата')
    await wrapper.get('#refund-form').trigger('submit')
    await flushPromises()

    expect(refundMock).toHaveBeenCalledWith('p-1', { amount: 4999, providerReference: 'R-7', note: 'двојна уплата' })
    expect(wrapper.find('[data-testid="refunds-empty"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="refund-notice"]').text()).toContain('ab12')
    wrapper.unmount()
  })

  it('refuses more than was paid, and a missing reference, before asking the server', async () => {
    neededMock.mockResolvedValue(page([row]))
    const wrapper = await show()
    await wrapper.get('[data-testid="refund-ab12"]').trigger('click')
    await wrapper.get('#refund-amount').setValue('5000')
    await wrapper.get('#refund-form').trigger('submit')
    await flushPromises()
    expect(refundMock).not.toHaveBeenCalled()
    expect(wrapper.find('#refund-amount-error').exists()).toBe(true)
    expect(wrapper.find('#refund-providerReference-error').exists()).toBe(true)
    wrapper.unmount()
  })
})
