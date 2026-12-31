import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import i18n from '@/i18n'
import TaskPlanCard from '@/components/agency/TaskPlanCard.vue'

/** Suggested tasks stay suggestions until an agency chooses them (AG-42). */

const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('@/services/api', () => ({ api: { get, post } }))

const option = (more) => ({ key: 'WEDDING', name: null, version: null, fits: true, tasks: [{ title: 'Одредете го буџетот', date: '2027-01-10' }, { title: 'Изберете сала', date: '2027-02-10' }], categories: ['VENUE'], program: [{ time: '17:00', text: 'Церемонија' }], ...more })

async function card(plan) {
  get.mockResolvedValue({ data: { asked: true, active: true, parts: ['TASKS', 'BUDGET', 'AGENDA'], filled: ['AGENDA'], options: [option({ key: 'o1', name: 'Наш собир', version: 2, fits: false }), option()], ...plan } })
  const wrapper = mount(TaskPlanCard, {
    props: { eventId: 'e1' },
    global: { plugins: [i18n], stubs: { RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } } },
  })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  get.mockReset()
  post.mockReset().mockResolvedValue({ data: {} })
  i18n.global.locale.value = 'mk'
})

describe('the template of an event', () => {
  it('that fits is offered with its counts and deadlines, and written in the chosen parts', async () => {
    const wrapper = await card()
    expect(wrapper.find('[data-testid="plan-pick"]').element.value).toBe('WEDDING')
    expect(wrapper.text()).toContain('Задачи: 2')
    // The event has a programme of its own already.
    expect(wrapper.find('[data-testid="plan-part-AGENDA"]').element.checked).toBe(false)
    await wrapper.find('[data-testid="plan-part-BUDGET"]').setValue(false)
    await wrapper.find('[data-testid="plan-template"]').trigger('click')
    await flushPromises()

    expect(post).toHaveBeenCalledWith('/events/e1/templates', { template: 'WEDDING', parts: ['TASKS'] })
    expect(wrapper.emitted('chosen')).toHaveLength(1)
    expect(wrapper.find('[data-testid="task-plan"]').exists()).toBe(false)
  })

  it('may be none at all', async () => {
    const wrapper = await card()
    await wrapper.find('[data-testid="plan-pick"]').setValue('')
    await wrapper.find('[data-testid="plan-empty"]').trigger('click')
    expect(post).toHaveBeenCalledWith('/events/e1/task-plan', { plan: 'EMPTY' })
  })

  it('made for another kind of event says so', async () => {
    const wrapper = await card()
    await wrapper.find('[data-testid="plan-pick"]').setValue('o1')
    expect(wrapper.text()).toContain('друг вид настан')
  })

  it('of a draft can be read, not chosen: it leads to activating', async () => {
    const wrapper = await card({ active: false })
    expect(wrapper.find('button').exists()).toBe(false)
    expect(wrapper.find('a').attributes('href')).toBe('/mk/dashboard/events/settings')
  })

  it('is not mentioned where nothing is asked', async () => {
    expect((await card({ asked: false, options: [] })).find('section').exists()).toBe(false)
  })
})
