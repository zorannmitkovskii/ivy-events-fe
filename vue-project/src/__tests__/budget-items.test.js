import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import i18n from '@/i18n'
import BudgetItems from '@/components/dashboard/budget/BudgetItems.vue'
import BudgetItemDialog from '@/components/dashboard/budget/BudgetItemDialog.vue'
import BudgetPayDialog from '@/components/dashboard/budget/BudgetPayDialog.vue'
import { budgetCsv } from '@/utils/budgetExport'

/** What was planned, agreed and paid, each on its own (AG-91). */

const item = (id, more = {}) => ({ id, category: 'VENUE', name: id, vendorName: null, responsible: null, note: null, planned: null,
  agreed: null, paid: 0, debt: 0, dueDate: null, overdue: false, fromBooking: false, payments: [], ...more })
i18n.global.locale.value = 'mk'
const options = { global: { plugins: [i18n], stubs: { teleport: true, transition: true } } }

describe('the items', () => {
  it('say why the plan is not enough, and which items', () => {
    const budget = { overBy: 4000, items: [item('Сала', { planned: 60, agreed: 75 }), item('Торта', { agreed: 9, category: 'OTHER' })],
      overruns: [{ reason: 'NOT_PLANNED', amount: 9, items: ['Торта'] }] }
    const text = mount(BudgetItems, { props: { budget }, ...options }).find('[data-testid=budget-overruns]').text()
    expect(text).toContain('не беа планирани')
    expect(text).toContain('Торта')
    expect(text).not.toContain('Сала')
  })

  it('a booking keeps its own payments, and nothing is offered where nothing may be changed', () => {
    const booked = item('Фотограф', { agreed: 100, debt: 60, paid: 40, fromBooking: true, payments: [{ id: 'p', kind: 'ADVANCE', amount: 40 }] })
    const budget = { overBy: 0, overruns: [], items: [booked] }
    expect(mount(BudgetItems, { props: { budget }, ...options }).text()).not.toContain('Запиши уплата')
    expect(mount(BudgetItems, { props: { budget, mayEdit: false }, ...options }).findAll('button')).toHaveLength(0)
  })
})

describe('writing one down', () => {
  async function filled(values) {
    const wrapper = mount(BudgetItemDialog, { props: { open: true }, ...options })
    for (const [id, value] of Object.entries(values)) await wrapper.find(`#budget-item-${id}`).setValue(value)
    await wrapper.find('form').trigger('submit')
    return wrapper
  }

  it('needs a planned or an agreed amount', async () => {
    const wrapper = await filled({ name: 'Сала' })
    expect(wrapper.emitted('save')).toBeUndefined()
    expect(wrapper.find('[role=alert]').text()).toContain('планиран или договорен')
  })

  it('only planned stays without an agreed amount; bought on the spot costs what was paid', async () => {
    expect((await filled({ name: 'Сала', planned: 500 })).emitted('save')[0]).toEqual([expect.objectContaining({ planned: 500, agreed: null }), null])
    expect((await filled({ name: 'Торта', paid: 90 })).emitted('save')[0]).toEqual([expect.objectContaining({ planned: null, agreed: 90 }), 90])
  })
})

describe('a payment', () => {
  it('starts from what is still owed, is named by its size, and cannot pay it twice', async () => {
    const wrapper = mount(BudgetPayDialog, { props: { item: item('Сала', { agreed: 80000, paid: 30000, debt: 50000 }) }, ...options })
    const amount = wrapper.find('#budget-pay-amount')
    expect(amount.element.value).toBe('50000')
    expect(wrapper.find('[data-testid=budget-pay-kind]').element.value).toBe('FINAL')

    await amount.setValue(80000)
    await wrapper.find('form').trigger('submit')
    expect(wrapper.emitted('save')).toBeUndefined()

    await amount.setValue(20000)
    expect(wrapper.find('[data-testid=budget-pay-kind]').element.value).toBe('INSTALLMENT')
    await wrapper.find('form').trigger('submit')
    await wrapper.find('form').trigger('submit')
    const [first, second] = wrapper.emitted('save').map(([payment]) => payment)
    expect(first).toMatchObject({ amount: 20000, kind: 'INSTALLMENT' })
    expect(second.id).toBe(first.id)
  })
})

it('the file has the sums of the page and no formulas', () => {
  const budget = { plan: 100, agreed: 80, paid: 30, debt: 50, unallocated: 20, overBy: 0, items: [item('=1+1', { agreed: 80, vendorName: 'А, Б' })] }
  const lines = budgetCsv({ currency: 'MKD', budget, t: (key) => key }).split('\n')
  expect(lines[3]).toBe('budget.debt,50,MKD')
  expect(lines.at(-1)).toContain("'=1+1")
  expect(lines.at(-1)).toContain('"А, Б"')
})
