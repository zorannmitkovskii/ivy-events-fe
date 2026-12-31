import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import AgencyCalendarPage from '@/pages/dashboard/AgencyCalendarPage.vue'
import { usePrivileges, __resetPrivileges } from '@/composables/usePrivileges'
import { calendarQuery, rememberCalendarQuery } from '@/utils/agencyEventsQuery'
import en from '@/i18n/locales/en.json'

/**
 * The agency calendar: events, deadlines and appointments on one grid and in
 * one week, with filters that every figure on the page follows (AG-59).
 */

const { calendar, route, replace, push } = vi.hoisted(() => ({
  calendar: vi.fn(), route: { params: { lang: 'en' }, query: {} }, replace: vi.fn(), push: vi.fn(),
}))
const roles = new Set()
const granted = []

vi.mock('@/services/agencyWorkspace.service', () => ({ agencyWorkspaceService: { calendar } }))
vi.mock('@/services/privileges.service', () => ({
  privilegesService: { mine: async () => ({ data: [{ type: 'AGENCY', privileges: [...granted] }] }) },
}))
vi.mock('@/services/auth.service', () => ({ hasRole: (role) => roles.has(role), getUserId: () => 'u-1' }))
vi.mock('vue-router', async () => ({
  ...(await vi.importActual('vue-router')),
  useRoute: () => route,
  useRouter: () => ({ push, replace }),
}))

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en } })
const ivana = { id: 'ivana', name: 'Ивана' }
const maja = { id: 'maja', name: 'Маја' }
const entry = (id, kind, eventId, title, from, more = {}) =>
  ({ id, kind, eventId, title, from, until: from, time: null, endTime: null, person: ivana, done: false, overdue: false, ...more })

// Far from the reader's own day: what counts as today is what the server says.
const board = () => ({
  viewer: 'OWNER', zone: 'Pacific/Kiritimati', today: '2031-05-14', riskWindowDays: 30,
  events: [
    { eventId: 'e1', name: 'Марија & Филип', categoryType: 'WEDDING', status: 'ACTIVE', draft: false, cancelled: false },
    { eventId: 'e2', name: 'Нацрт свадба', categoryType: 'WEDDING', status: 'DRAFT', draft: true, cancelled: false },
  ],
  entries: [
    entry('t0', 'TASK', 'e1', 'Late one', '2031-05-10', { overdue: true }),
    entry('t1', 'TASK', 'e1', 'Confirm catering', '2031-05-16', { person: maja }),
    entry('t2', 'TASK', 'e2', 'Draft deadline', '2031-05-17'),
    entry('e1', 'EVENT', 'e1', 'Марија & Филип', '2031-05-17'),
    entry('b1', 'BOOKING', 'e1', 'Бенд', '2031-05-17', { until: '2031-05-18', time: '20:00:00', endTime: '02:00:00' }),
    entry('e2', 'EVENT', 'e2', 'Нацрт свадба', '2031-05-20'),
  ],
})

async function render() {
  const wrapper = mount(AgencyCalendarPage, { global: { plugins: [i18n], stubs: { CreateEventOnDayModal: true } } })
  await flushPromises()
  return wrapper
}
const kpi = (wrapper, name) => wrapper.get(`[data-testid="kpi-${name}"] strong`).text()

beforeEach(() => {
  roles.clear()
  roles.add('AGENCY')
  granted.length = 0
  route.query = {}
  rememberCalendarQuery({})
  push.mockReset()
  replace.mockReset()
  __resetPrivileges()
  calendar.mockReset().mockImplementation(async () => ({ data: board() }))
})

describe('the agency calendar', () => {
  it('names itself for the role, and starts an event on a day only for who may create them', async () => {
    roles.clear()
    roles.add('AGENCY_MEMBER')
    const wrapper = await render()
    expect(wrapper.get('h1').text()).toBe('My calendar')
    expect(wrapper.find('.day-add').exists()).toBe(false)

    granted.push('agency:events-create')
    await usePrivileges().load({ force: true })
    await flushPromises()
    await wrapper.get('[data-day="2031-05-14"] .day-add').trigger('click')
    const modal = wrapper.get('create-event-on-day-modal-stub')
    expect(modal.attributes('open')).toBe('true')
    expect(modal.attributes('day')).toBe('2031-05-14')
  })

  it('takes today from the server, in the agency\'s zone', async () => {
    const wrapper = await render()
    expect(wrapper.get('.cal-day.is-today').attributes('data-day')).toBe('2031-05-14')
    expect(wrapper.text()).toContain('Next 30 days')
  })

  it('draws what runs past midnight on both days, and lists and counts it once', async () => {
    const wrapper = await render()
    const drawn = wrapper.findAll('[data-entry="BOOKING-b1"]')
    expect(drawn).toHaveLength(2)
    expect(wrapper.find('[data-day="2031-05-18"] [data-entry="BOOKING-b1"]').exists()).toBe(true)

    await wrapper.findAll('.view-switch button').at(1).trigger('click')
    const rows = wrapper.findAll('.week-item').filter((row) => row.text().includes('Бенд'))
    expect(rows).toHaveLength(1)
    expect(rows[0].text()).toContain('20:00–02:00')
  })

  it('leaves hidden drafts out of the grid and out of every figure', async () => {
    const wrapper = await render()
    expect(kpi(wrapper, 'events')).toBe('2')
    expect(kpi(wrapper, 'deadlines')).toBe('2')

    await wrapper.get('[data-testid="filter-drafts"]').setValue(false)
    expect(kpi(wrapper, 'events')).toBe('1')
    expect(kpi(wrapper, 'deadlines')).toBe('1')
    expect(wrapper.text()).not.toContain('Нацрт свадба')
    expect(wrapper.text()).not.toContain('Draft deadline')
  })

  it('filters by organizer, event, type and deadline', async () => {
    const wrapper = await render()
    const drawn = () => [...new Set(wrapper.findAll('[data-entry]').map((chip) => chip.attributes('data-entry')))]

    await wrapper.get('[data-testid="filter-person"]').setValue('maja')
    expect(drawn()).toEqual(['TASK-t1'])
    await wrapper.get('[data-testid="filter-person"]').setValue('')
    await wrapper.get('[data-testid="filter-event"]').setValue('e2')
    expect(drawn()).toEqual(['TASK-t2', 'EVENT-e2'])
    await wrapper.get('[data-testid="filter-event"]').setValue('')
    await wrapper.get('[data-testid="filter-kind"]').setValue('EVENT')
    expect(drawn()).toEqual(['EVENT-e1', 'EVENT-e2'])
    await wrapper.get('[data-testid="filter-kind"]').setValue('')
    await wrapper.get('[data-testid="filter-due"]').setValue('overdue')
    expect(drawn()).toEqual(['TASK-t0'])
  })

  it('opens a task, and coming back finds the same period, view and filters', async () => {
    const wrapper = await render()
    await wrapper.findAll('.view-switch button').at(1).trigger('click')
    await wrapper.get('[data-testid="filter-kind"]').setValue('TASK')
    await wrapper.get('[data-testid="calendar-next"]').trigger('click')
    await wrapper.get('[data-testid="calendar-today"]').trigger('click')
    await wrapper.findAll('.week-open')[0].trigger('click')
    expect(push).toHaveBeenCalledWith({ path: '/en/agency/tasks', query: { task: 't1' } })

    await wrapper.get('[data-testid="calendar-next"]').trigger('click')
    const left = { view: 'week', day: '2031-05-21', kind: 'TASK' }
    expect(replace).toHaveBeenLastCalledWith({ query: left })
    expect(calendarQuery()).toEqual(left)
    wrapper.unmount()

    const back = await render()
    expect(back.get('.card-head h2').text()).toContain('21')
    expect(back.get('[data-testid="filter-kind"]').element.value).toBe('TASK')
  })
})
