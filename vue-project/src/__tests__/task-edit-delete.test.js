import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import mk from '@/i18n/locales/mk.json'

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), del: vi.fn() }))
vi.mock('@/services/api', () => ({ api }))
vi.mock('@/store/onboarding.store', () => ({ onboardingStore: { eventId: 'e1' } }))
vi.mock('vue-router', async (original) => ({
  ...(await original()),
  useRoute: () => ({ params: { lang: 'mk' }, query: {} }),
  useRouter: () => ({ replace: vi.fn() }),
}))

const { confirmState, settleConfirm } = await import('@/composables/useConfirm')
const TasksPage = (await import('@/pages/dashboard/TasksPage.vue')).default
const i18n = createI18n({ legacy: false, locale: 'mk', messages: { mk } })

const task = { id: 'a', title: 'Торта', status: 'PENDING', priority: 'HIGH', type: 'TASK', date: '2027-02-10T12:00:00' }

async function show() {
  api.get.mockImplementation(async () => [{ ...task }])
  const page = mount(TasksPage, { global: { plugins: [i18n], stubs: { PageHeader: true, teleport: true, Transition: false } } })
  await flushPromises()
  return page
}

async function openTask(page) {
  await page.find('.task-row').trigger('click')
  await flushPromises()
}

beforeEach(() => {
  vi.resetAllMocks()
  localStorage.clear()
})

describe('a task in the list', () => {
  it('can be saved as done from the form, in the status the server knows', async () => {
    const page = await show()
    api.put.mockResolvedValue({ ...task, status: 'DONE' })
    await openTask(page)

    await page.findAll('form select')[0].setValue('DONE')
    await page.find('form').trigger('submit')
    await flushPromises()

    expect(api.put).toHaveBeenCalledWith('/tasks/a', expect.objectContaining({ status: 'DONE' }))
    expect(page.find('form').exists()).toBe(false)
  })

  it('keeps the form open when saving fails', async () => {
    const page = await show()
    api.put.mockRejectedValue(new Error('no'))
    await openTask(page)
    await page.find('form').trigger('submit')
    await flushPromises()
    expect(page.find('form').exists()).toBe(true)
  })

  it('saves a new priority, and goes back when the server refuses', async () => {
    const page = await show()
    const select = page.find('.priority-select')
    api.put.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('no'))

    await select.setValue('LOW')
    await flushPromises()
    expect(api.put).toHaveBeenCalledWith('/tasks/a', { priority: 'LOW' })

    await select.setValue('MEDIUM')
    await flushPromises()
    expect(page.find('.priority-select').element.value).toBe('HIGH')
  })

  it('is deleted only after the question is answered', async () => {
    const page = await show()
    api.del.mockResolvedValue(null)
    await openTask(page)

    await page.find('[data-testid=task-delete]').trigger('click')
    expect(confirmState.message).toContain('Торта')
    settleConfirm(false)
    await flushPromises()
    expect(api.del).not.toHaveBeenCalled()

    await page.find('[data-testid=task-delete]').trigger('click')
    settleConfirm(true)
    await flushPromises()
    expect(api.del).toHaveBeenCalledWith('/tasks/a')
    expect(page.findAll('.task-row')).toHaveLength(0)
  })

  it('offers no delete on a task not yet made', async () => {
    const page = await show()
    await page.findAll('button').find((b) => b.text() === mk.tables.tasks.addTask).trigger('click')
    await flushPromises()
    expect(page.find('form').exists()).toBe(true)
    expect(page.find('[data-testid=task-delete]').exists()).toBe(false)
  })
})
