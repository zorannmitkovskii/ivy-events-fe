import { describe, it, expect, vi } from 'vitest'
import { ref } from 'vue'
import { mount } from '@vue/test-utils'
import i18n from '@/i18n'

/*
 * Production, an event with no budget yet: an empty white toolbar sat above
 * the empty state (it has buttons only once there is a budget), and the empty
 * state's icon was a dollar sign on a denar budget.
 */
const hasBudget = ref(false)
vi.mock('@/composables/useBudget', () => ({
  useBudget: () => ({
    currency: ref('MKD'), budget: ref({ items: [], overruns: [] }), loadFailed: ref(false),
    hasBudget, loadBudget: vi.fn(), saveBudget: vi.fn(), saveItem: vi.fn(), removeItem: vi.fn(), pay: vi.fn(), takeBack: vi.fn(),
  }),
}))

const BudgetPage = (await import('@/pages/userDashboard/BudgetPage.vue')).default

const mountPage = () => mount(BudgetPage, {
  global: {
    plugins: [i18n],
    stubs: { PageHeader: true, BudgetSummaryCards: true, BudgetItems: true, AddBudgetDialog: true, BudgetItemDialog: true, BudgetPayDialog: true },
  },
})

describe('budget page before there is a budget', () => {
  it('shows no empty toolbar and no dollar sign', () => {
    hasBudget.value = false
    const w = mountPage()
    expect(w.findComponent({ name: 'DashboardToolbar' }).exists()).toBe(false)
    expect(w.find('.empty-card').exists()).toBe(true)
    expect(w.find('.empty-icon').html()).not.toContain('M17 5H9.5')
  })

  it('brings the toolbar back with its buttons once there is one', () => {
    hasBudget.value = true
    const w = mountPage()
    expect(w.findComponent({ name: 'DashboardToolbar' }).exists()).toBe(true)
  })
})
