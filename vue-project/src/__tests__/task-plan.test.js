import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import i18n from '@/i18n'
import TaskPlanCard from '@/components/agency/TaskPlanCard.vue'

/** Suggested tasks stay suggestions until an agency chooses them (AG-42). */

const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('@/services/api', () => ({ api: { get, post } }))

const suggestions = [{ title: 'Одредете го буџетот', usualDay: '2027-01-10' }, { title: 'Изберете сала', usualDay: '2027-02-10' }]

async function card(plan) {
  get.mockResolvedValue({ data: { asked: true, chosen: null, active: true, suggestions, ...plan } })
  const wrapper = mount(TaskPlanCard, {
    props: { eventId: 'e1' },
    global: { plugins: [i18n], stubs: { RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } } },
  })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  get.mockReset()
  post.mockReset()
  i18n.global.locale.value = 'mk'
})

describe('the suggested tasks', () => {
  it('are chosen with one press, and the list is read again', async () => {
    const wrapper = await card()
    expect(wrapper.findAll('li')).toHaveLength(2)
    post.mockResolvedValue({ data: { asked: false, chosen: 'TEMPLATE', active: true, suggestions: [] } })
    await wrapper.find('[data-testid="plan-template"]').trigger('click')
    await flushPromises()

    expect(post).toHaveBeenCalledWith('/events/e1/task-plan', { plan: 'TEMPLATE' })
    expect(wrapper.emitted('chosen')).toHaveLength(1)
    expect(wrapper.find('[data-testid="task-plan"]').exists()).toBe(false)
  })

  it('of a draft can be read, not chosen: it leads to activating', async () => {
    const wrapper = await card({ active: false })
    expect(wrapper.find('button').exists()).toBe(false)
    expect(wrapper.find('a').attributes('href')).toBe('/mk/dashboard/events/settings')
  })

  it('a company event gets only the empty plan', async () => {
    const wrapper = await card({ suggestions: [] })
    expect(wrapper.find('[data-testid="plan-template"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="plan-empty"]').exists()).toBe(true)
  })

  it('are not mentioned where nothing is asked', async () => {
    expect((await card({ asked: false })).find('section').exists()).toBe(false)
  })
})
