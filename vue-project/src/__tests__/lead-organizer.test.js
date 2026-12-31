import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import i18n from '@/i18n'
import LeadOrganizerCard from '@/components/agency/LeadOrganizerCard.vue'

/** The lead is picked from the agency's own team (AG-06), and the others help beside them (AG-53). */

const { get, put, del } = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), del: vi.fn() }))
vi.mock('@/services/api', () => ({ api: { get, put, del } }))

const task = { id: 't1', title: 'Цвеќе', date: '2027-05-04T10:00:00', status: 'PENDING' }
const ana = { id: 'a', name: 'Ана', lead: true, work: null, openTasks: [] }
const eva = { id: 'e', name: 'Ева', lead: false, work: 'GUEST_MANAGER', openTasks: [task] }
const marko = { id: 'm', name: 'Марко' }

let wrapper
async function card(team) {
  get.mockResolvedValue({ data: { members: [ana], others: [marko], ...team } })
  wrapper = mount(LeadOrganizerCard, { props: { eventId: 'e1' }, global: { plugins: [i18n], stubs: { teleport: true } } })
  await flushPromises()
  return wrapper
}
const at = (id) => wrapper.find(`[data-testid="${id}"]`)

beforeEach(() => {
  for (const call of [get, put, del]) call.mockReset()
  i18n.global.locale.value = 'mk'
})

describe('the lead organizer', () => {
  it('is changed only after another person is picked and saved', async () => {
    await card()
    expect(at('lead-save').exists()).toBe(false)

    await at('lead-pick').setValue('m')
    expect(at('lead-tasks').exists()).toBe(false)
    put.mockResolvedValue({ data: { eventId: 'e1', primaryOrganizerId: 'm' } })
    get.mockResolvedValue({ data: { members: [{ ...marko, lead: true, openTasks: [] }], others: [{ id: 'a', name: 'Ана' }] } })
    await at('lead-save').trigger('click')
    await flushPromises()

    expect(put).toHaveBeenCalledWith('/events/e1/primary-organizer', { organizerId: 'm', moveTasks: false })
    expect(wrapper.find('[role="status"]').exists()).toBe(true)
    expect(at('lead-save').exists()).toBe(false)
  })

  it('asks where the open tasks of the previous one go', async () => {
    await card({ members: [{ ...ana, openTasks: [task] }] })
    await at('lead-pick').setValue('m')
    expect(at('lead-tasks').text()).toContain('Ана')
    put.mockResolvedValue({ data: {} })
    await at('lead-save').trigger('click')
    expect(put.mock.calls[0][1]).toEqual({ organizerId: 'm', moveTasks: true })
  })

  it('who left the team reads as nobody chosen', async () => {
    await card({ members: [] })
    expect(at('lead-pick').element.value).toBe('')
    expect(at('lead-pick').findAll('option')).toHaveLength(2)
  })

  it('is not offered on an event no agency runs', async () => {
    get.mockRejectedValue(new Error('422'))
    wrapper = mount(LeadOrganizerCard, { props: { eventId: 'e1' }, global: { plugins: [i18n] } })
    await flushPromises()
    expect(wrapper.find('section').exists()).toBe(false)
  })
})

describe('the others on the event', () => {
  it('are added with the part they do', async () => {
    await card()
    await at('helper-pick').setValue('m')
    await at('helper-work').setValue('CHECK_IN_STAFF')
    put.mockResolvedValue({ data: { members: [ana, { ...marko, work: 'CHECK_IN_STAFF', openTasks: [] }], others: [] } })
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(put).toHaveBeenCalledWith('/events/e1/agency-team/m', { work: 'CHECK_IN_STAFF' })
    expect(at('event-helper').text()).toContain('Марко')
  })

  it('leave only after it is said who takes over their open tasks', async () => {
    await card({ members: [ana, eva] })
    await at('event-helper').find('button').trigger('click')
    expect(at('leaving-tasks').text()).toContain('Цвеќе')
    expect(at('remove-confirm').attributes('disabled')).toBeDefined()

    await at('takes-over').setValue('a')
    del.mockResolvedValue({ data: { members: [{ ...ana, openTasks: [task] }], others: [marko] } })
    await at('remove-confirm').trigger('click')
    await flushPromises()
    expect(del).toHaveBeenCalledWith('/events/e1/agency-team/e', { params: { transferTo: 'a' } })
    expect(at('event-helper').exists()).toBe(false)
  })

  it('stay on the list when the removal fails, with the reason in the dialog', async () => {
    await card({ members: [ana, eva] })
    await at('event-helper').find('button').trigger('click')
    await at('takes-over').setValue('nobody')
    del.mockRejectedValue(new Error('x'))
    await at('remove-confirm').trigger('click')
    await flushPromises()
    expect(del.mock.calls[0][1]).toEqual({ params: { leaveOpen: true } })
    expect(at('event-helper').exists()).toBe(true)
    expect(at('takes-over').element.value).toBe('nobody')
    expect(wrapper.find('[role="alert"]').exists()).toBe(true)
  })
})
