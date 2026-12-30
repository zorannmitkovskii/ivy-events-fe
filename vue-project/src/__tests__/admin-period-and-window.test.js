import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import mk from '@/i18n/locales/mk.json'
import EventsByMonthChart from '@/components/dashboard/EventsByMonthChart.vue'
import AdminOverviewPage from '@/pages/adminDashboard/AdminOverviewPage.vue'
import AdminSettingsPage from '@/pages/adminDashboard/AdminSettingsPage.vue'
import AdminEventPage from '@/pages/adminDashboard/AdminEventPage.vue'

const api = vi.hoisted(() => ({
  admin: vi.fn(), riskWindow: vi.fn(), setRiskWindow: vi.fn(), agencies: vi.fn(), events: vi.fn(), query: {},
}))

vi.mock('@/services/analytics.service', () => ({
  analyticsService: { admin: api.admin, riskWindow: api.riskWindow, setRiskWindow: api.setRiskWindow, adminRevenue: vi.fn().mockResolvedValue({}) },
}))
vi.mock('@/services/agencyRegistry.service', async (original) => ({
  ...(await original()), agencyRegistryService: { page: api.agencies },
}))
vi.mock('@/services/events.service', () => ({ eventsService: { adminPage: api.events, getAll: vi.fn() } }))
vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { lang: 'mk' }, query: api.query }),
  useRouter: () => ({ replace: vi.fn() }),
  RouterLink: { props: ['to'], template: '<a :data-to="JSON.stringify(to)"><slot /></a>' },
}))
vi.mock('chart.js', () => {
  class Chart { static register() {} destroy() {} }
  return { Chart, BarController: {}, BarElement: {}, CategoryScale: {}, LinearScale: {}, Tooltip: {} }
})

const render = (component, options = {}) =>
  mount(component, {
    ...options,
    global: {
      plugins: [createI18n({ legacy: false, locale: 'mk', messages: { mk } })],
      stubs: { RevenueCard: true, AuthLocationInput: true },
      mocks: { $t: (key) => key },
    },
  })

beforeEach(() => {
  Object.values(api).forEach((mock) => mock.mockReset?.())
  api.query = {}
})
afterEach(() => vi.useRealTimers())

const overview = {
  totals: { eventCount: 4, guestCount: 0 },
  statusBreakdown: { ACTIVE: 2, DRAFT: 2 },
  upcoming: { next30: 1, next60: 2, next90: 2 },
  monthly: [{ month: '2027-03', count: 2 }],
  chart: { from: '2027-03-10', to: '2028-02-29', counted: 2, undated: 1, outside: 1 },
  attention: { total: 0, items: [] },
}

describe('AD-06: what the month chart and the shortcut count', () => {
  it('says the period with its years and accounts for every event of the total', () => {
    const text = render(EventsByMonthChart, { props: { points: overview.monthly, chart: overview.chart } }).text()
    expect(text).toContain('По датум на одржување, од 10 мар 2027 до 29 фев 2028.')
    expect(text).toContain('Во графиконот се 2 од вкупно 4 настани.')
    expect(text).toContain('Без датум: 1.')
    expect(text).toContain('Надвор од овие месеци: 1.')
  })

  it('opens the list of exactly the events the badge counts', async () => {
    api.admin.mockResolvedValue({ data: overview })
    const page = render(AdminOverviewPage)
    await flushPromises()
    const tile = page.findAll('a').find((a) => a.attributes('data-to')?.includes('"status":"ACTIVE"'))
    expect(tile.text()).toContain('2 активни')
    expect(page.text()).toContain('Од денес до 60 дена')
  })

  it('shows no badge for a period the list cannot follow', async () => {
    api.query = { from: '2027-03-10' }
    api.admin.mockResolvedValue({ data: overview })
    const page = render(AdminOverviewPage)
    await flushPromises()
    expect(page.text()).not.toContain('2 активни')
  })
})

describe('AD-08: an active service is not a coming event', () => {
  it('marks the past and the undated, and today is not past', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-06-10T22:30:00Z') }) // 11 June in Skopje
    api.query = { status: 'ACTIVE' }
    api.events.mockResolvedValue({ data: { content: [
      { id: '1', name: 'Вчера', status: 'ACTIVE', date: '2027-06-10' },
      { id: '2', name: 'Денес', status: 'ACTIVE', date: '2027-06-11' },
      { id: '3', name: 'Без ден', status: 'ACTIVE', date: null },
    ], page: 0, size: 10, totalElements: 3, totalPages: 1 } })
    const page = render(AdminEventPage)
    await flushPromises()
    expect(api.events.mock.calls[0][0]).toMatchObject({ status: 'ACTIVE' })
    expect(page.findAll('[data-testid="past"]')).toHaveLength(1)
    expect(page.text()).toContain('10 јун 2027')
    expect(page.text()).toContain('Без датум')
    expect(page.find('[data-testid="active-note"]').exists()).toBe(true)
  })
})

describe("AD-09: whose risk window is being changed", () => {
  const A = { orgId: 'a', name: 'Агенција А', riskWindowDays: 30, isDefault: true }
  const B = { orgId: 'b', name: 'Агенција Б', riskWindowDays: 45, isDefault: false }
  const later = () => { let done; const promise = new Promise((resolve) => { done = resolve }); return { promise, done } }

  async function found() {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    api.agencies.mockResolvedValue({ success: true, data: { content: [{ id: 'a', name: A.name }, { id: 'b', name: B.name }] } })
    const page = render(AdminSettingsPage)
    await page.find('[data-testid="agency-search"]').setValue('Агенција')
    vi.advanceTimersByTime(300)
    await flushPromises()
    return { page, buttons: page.findAll('[data-testid="agency-results"] button') }
  }

  it('has nothing to save until an agency is chosen, then shows name, value and origin', async () => {
    api.riskWindow.mockResolvedValue({ success: true, data: A })
    const { page, buttons } = await found()
    expect(page.find('[data-testid="window-form"]').exists()).toBe(false)
    await buttons[0].trigger('click')
    await flushPromises()
    expect(page.find('[data-testid="window-form"] h4').text()).toBe(A.name)
    expect(page.find('[data-testid="window-now"]').text()).toContain('Сега: 30 дена')
    expect(page.find('[data-testid="window-now"]').text()).toContain('Наследено')
  })

  it('drops the late answer about the agency picked before', async () => {
    const slow = later()
    api.riskWindow.mockImplementation((id) => (id === 'a' ? slow.promise : Promise.resolve({ success: true, data: B })))
    const { page, buttons } = await found()
    await buttons[0].trigger('click')
    await buttons[1].trigger('click')
    await flushPromises()
    slow.done({ success: true, data: A })
    await flushPromises()
    expect(page.find('h4').text()).toBe(B.name)
    expect(page.find('[data-testid="window-days"]').element.value).toBe('45')
  })

  it('drops a late save as well', async () => {
    const slow = later()
    api.riskWindow.mockImplementation((id) => Promise.resolve({ success: true, data: id === 'a' ? A : B }))
    api.setRiskWindow.mockReturnValue(slow.promise)
    const { page, buttons } = await found()
    await buttons[0].trigger('click')
    await flushPromises()
    await page.find('[data-testid="window-form"]').trigger('submit')
    await buttons[1].trigger('click')
    await flushPromises()
    slow.done({ success: true, data: { ...A, riskWindowDays: 7 } })
    await flushPromises()
    expect(page.find('[data-testid="window-days"]').element.value).toBe('45')
    expect(page.text()).not.toContain('Зачувано.')
  })

  it.each(['', '0', '366', '2.5'])('does not save "%s" days', async (value) => {
    api.riskWindow.mockResolvedValue({ success: true, data: A })
    const { page, buttons } = await found()
    await buttons[0].trigger('click')
    await flushPromises()
    await page.find('[data-testid="window-days"]').setValue(value)
    await page.find('[data-testid="window-form"]').trigger('submit')
    expect(api.setRiskWindow).not.toHaveBeenCalled()
  })
})
