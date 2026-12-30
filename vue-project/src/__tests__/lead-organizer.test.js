import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import i18n from '@/i18n'
import LeadOrganizerCard from '@/components/agency/LeadOrganizerCard.vue'

/** The lead is picked from the agency's own team (AG-06). */

const { get, put } = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn() }))
vi.mock('@/services/api', () => ({ api: { get, put } }))

const team = [{ id: 'a', name: 'Ана' }, { id: 'm', name: 'Марко' }]

async function card(choice) {
  get.mockResolvedValue({ data: { primaryOrganizerId: 'a', team, ...choice } })
  const wrapper = mount(LeadOrganizerCard, { props: { eventId: 'e1' }, global: { plugins: [i18n] } })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  get.mockReset()
  put.mockReset()
  i18n.global.locale.value = 'mk'
})

describe('the lead organizer', () => {
  it('is changed only after another person is picked and saved', async () => {
    const wrapper = await card()
    expect(wrapper.find('[data-testid="lead-save"]').exists()).toBe(false)

    await wrapper.find('select').setValue('m')
    put.mockResolvedValue({ data: { eventId: 'e1', primaryOrganizerId: 'm' } })
    await wrapper.find('[data-testid="lead-save"]').trigger('click')
    await flushPromises()

    expect(put).toHaveBeenCalledWith('/events/e1/primary-organizer', { organizerId: 'm' })
    expect(wrapper.find('[role="status"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="lead-save"]').exists()).toBe(false)
  })

  it('who left the team reads as nobody chosen', async () => {
    const wrapper = await card({ primaryOrganizerId: 'gone' })
    expect(wrapper.find('select').element.value).toBe('')
    expect(wrapper.findAll('option')).toHaveLength(3)
  })

  it('is not offered on an event no agency runs', async () => {
    get.mockRejectedValue(new Error('422'))
    const wrapper = mount(LeadOrganizerCard, { props: { eventId: 'e1' }, global: { plugins: [i18n] } })
    await flushPromises()
    expect(wrapper.find('section').exists()).toBe(false)
  })
})
