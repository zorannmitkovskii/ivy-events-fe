import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import mk from '@/i18n/locales/mk.json'
import en from '@/i18n/locales/en.json'
import sq from '@/i18n/locales/sq.json'

/** Work whose usual time had passed before the wedding was created: apart from the list, cleared in bulk. */

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), del: vi.fn() }))
vi.mock('@/services/api', () => ({ api }))
vi.mock('@/store/onboarding.store', () => ({ onboardingStore: { eventId: 'e1' } }))
vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { lang: 'mk' }, query: {} }),
  useRouter: () => ({ replace: vi.fn() }),
}))

const TasksPage = (await import('@/pages/dashboard/TasksPage.vue')).default
const i18n = createI18n({ legacy: false, locale: 'mk', messages: { mk } })

const task = (id, extra = {}) => ({ id, title: `Задача ${id}`, status: 'PENDING', date: '2026-12-21T10:00:00', catchUp: false, ...extra })

async function show(list) {
  api.get.mockResolvedValue(list)
  const page = mount(TasksPage, { global: { plugins: [i18n], stubs: { PageHeader: true } } })
  await flushPromises()
  return page
}

const button = (page, text) => page.findAll('button').find((b) => b.text() === text)
const texts = mk.tables.tasks.catchUp

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
})

describe('the catch-up group', () => {
  it('holds only what is still waiting, and keeps it out of the list', async () => {
    const page = await show([
      task('a', { catchUp: true }),
      task('b'),
      task('c', { catchUp: true, status: 'DONE' }),
    ])

    expect(page.find('[data-testid=catch-up]').text()).toContain('Задача a')
    expect(page.find('[data-testid=catch-up]').text()).not.toContain('Задача c')
    expect(page.findAll('.task-row').map((row) => row.find('.task-name').text())).toEqual(['Задача b', 'Задача c'])
  })

  it('is absent when there is nothing to catch up on', async () => {
    expect((await show([task('b')])).find('[data-testid=catch-up]').exists()).toBe(false)
  })

  it('marks everything chosen as done in one request', async () => {
    const page = await show([task('a', { catchUp: true }), task('b', { catchUp: true })])
    api.post.mockResolvedValue({ success: true, data: 2 })

    await page.find('.all input').trigger('change')
    await button(page, texts.done).trigger('click')
    await flushPromises()

    expect(api.post).toHaveBeenCalledWith('/events/e1/task-board/catch-up', { taskIds: ['a', 'b'], done: true })
    // The list, read again; the suggested tasks are asked for once (AG-42).
    expect(api.get.mock.calls.filter(([url]) => url === '/tasks')).toHaveLength(2)
  })

  it('asks before removing', async () => {
    const page = await show([task('a', { catchUp: true })])

    await page.find('li input').trigger('change')
    await button(page, texts.remove).trigger('click')
    expect(api.post).not.toHaveBeenCalled()
    await button(page, texts.removeAction).trigger('click')

    expect(api.post).toHaveBeenCalledWith('/events/e1/task-board/catch-up', { taskIds: ['a'], done: false })
  })

  it('shows a few first, and all of them before acting on all', async () => {
    const page = await show(Array.from({ length: 20 }, (_, i) => task(`t${i}`, { catchUp: true })))

    expect(page.findAll('.catch-up li')).toHaveLength(6)
    await page.find('.all input').trigger('change')
    expect(page.findAll('.catch-up li')).toHaveLength(20)
  })
})

it('names who a task is for only when it is not the couple together', async () => {
  const page = await show([task('a', { assignee: 'AGENCY' }), task('b', { assignee: 'COUPLE' })])
  const [agency, couple] = page.findAll('.task-row')

  expect(agency.text()).toContain(mk.tables.tasks.assignee.AGENCY)
  expect(couple.find('.task-who').exists()).toBe(false)
})

it('says the same in all three languages', () => {
  for (const block of ['catchUp', 'assignee']) {
    expect(Object.keys(en.tables.tasks[block])).toEqual(Object.keys(mk.tables.tasks[block]))
    expect(Object.keys(sq.tables.tasks[block])).toEqual(Object.keys(mk.tables.tasks[block]))
  }
})
