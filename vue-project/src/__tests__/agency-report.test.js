import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import en from '@/i18n/locales/en.json'

/** The report's figures, the list behind each, and the file: one selection (AG-118). */

const api = vi.hoisted(() => ({ home: vi.fn(), events: vi.fn(), exportEvents: vi.fn() }))
const route = vi.hoisted(() => ({ params: { lang: 'en' }, query: {} }))
const replace = vi.hoisted(() => vi.fn())
vi.mock('@/services/agencyWorkspace.service', () => ({ agencyWorkspaceService: api }))
vi.mock('@/services/crm.service', () => ({ crmService: { agencySettings: async () => ({ data: null }) } }))
vi.mock('vue-router', async () => ({ ...(await vi.importActual('vue-router')), useRoute: () => route, useRouter: () => ({ replace }) }))

const Page = (await import('@/pages/dashboard/AgencyReportsPage.vue')).default
const { reportOf } = await import('@/composables/useAgencyReport')

const event = (over) => ({ status: 'ACTIVE', planning: 'ACTIVE', date: '2027-05-01', overdueTasks: 0, confirmedCount: 0, declinedCount: 0, awaitingCount: 0, plannedBudget: null, spentBudget: null, ...over })
const ROWS = [event({ overdueTasks: 2 }), event({ date: '2027-06-01', plannedBudget: 1000, spentBudget: 0, currency: 'EUR' }), event({ status: 'DRAFT', planning: 'DRAFT', date: null, overdueTasks: 5 })]

async function page() {
  const wrapper = mount(Page, { global: { plugins: [createI18n({ legacy: false, locale: 'en', messages: { en } })],
    stubs: { RouterLink: { props: ['to'], template: '<a :data-to="JSON.stringify(to)"><slot /></a>' } } } })
  await flushPromises()
  return wrapper
}
const figure = (wrapper, key) => wrapper.find(`[data-testid=report-${key}]`)
const leadsTo = (wrapper, key) => JSON.parse(figure(wrapper, key).attributes('data-to')).query

beforeEach(() => {
  vi.clearAllMocks()
  route.query = {}
  api.events.mockResolvedValue({ data: { rows: ROWS, organizers: [{ id: 'maja', name: 'Маја' }] } })
  api.home.mockResolvedValue({ data: { kpis: { overdueTasks: 2, awaitingRsvp: 0, overBudgetEvents: 0 } } })
})

describe('the figures', () => {
  it('counts one draft and two active, and late work in the active ones only', () => {
    expect(reportOf(ROWS)).toMatchObject({ active: 2, drafts: 1, overdue: 2, undated: 1, months: [{ month: '2027-05', count: 1 }, { month: '2027-06', count: 1 }] })
  })

  it('tells zero from unknown', () => {
    expect(reportOf(ROWS)).toMatchObject({ rate: null, spent: [{ currency: 'EUR', amount: 0 }] })
    expect(reportOf([event({})]).spent).toBeNull()
    expect(reportOf([event({ awaitingCount: 4 })]).rate).toBe(0)
  })

  it('keeps currencies apart', () => {
    expect(reportOf([event({ spentBudget: 5, currency: 'EUR' }), event({ spentBudget: 7, currency: 'MKD' }), event({ spentBudget: 0, currency: 'USD' })]).spent)
      .toEqual([{ currency: 'EUR', amount: 5 }, { currency: 'MKD', amount: 7 }])
  })
})

describe('the page', () => {
  it('opens the list and asks for the file with the period and lead it counted', async () => {
    route.query = { dateFrom: '2027-01-01', dateTo: '2027-12-31', leadId: 'maja' }
    const asked = { ...route.query }
    const wrapper = await page()
    expect(api.events).toHaveBeenCalledWith(asked)
    expect(leadsTo(wrapper, 'active')).toEqual({ ...asked, status: 'ACTIVE' })
    expect(leadsTo(wrapper, 'drafts')).toEqual({ ...asked, status: 'DRAFT' })
    expect(leadsTo(wrapper, 'spent')).toEqual(asked)

    api.exportEvents.mockResolvedValue(new Blob(['x']))
    URL.createObjectURL = vi.fn(() => 'blob:x')
    URL.revokeObjectURL = vi.fn()
    await wrapper.findAll('button').find((b) => b.text().includes('CSV')).trigger('click')
    await flushPromises()
    expect(api.exportEvents).toHaveBeenCalledWith(asked)
  })

  it('reads again for a new period, and not for one that runs backwards', async () => {
    const wrapper = await page()
    await wrapper.find('[data-testid=report-from]').setValue('2027-05-01')
    await flushPromises()
    expect(api.events).toHaveBeenLastCalledWith({ dateFrom: '2027-05-01' })
    expect(replace).toHaveBeenLastCalledWith({ query: { dateFrom: '2027-05-01' } })

    api.events.mockClear()
    await wrapper.find('[data-testid=report-to]').setValue('2027-04-01')
    await flushPromises()
    expect(api.events).not.toHaveBeenCalled()
    expect(wrapper.find('[role=alert]').text()).toContain('after the end date')
    expect(wrapper.find('.kpis').exists()).toBe(false)
  })

  it('shows no figures when the events could not be read, and says so for today\'s state alone', async () => {
    api.home.mockRejectedValue(new Error('offline'))
    expect((await page()).find('[data-testid=report-now]').text()).toContain('not available')

    api.events.mockRejectedValue(new Error('offline'))
    const wrapper = await page()
    expect(wrapper.find('.kpis').exists()).toBe(false)
    expect(wrapper.find('[role=alert]').text()).toContain('could not be loaded')
  })
})
