import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import en from '@/i18n/locales/en.json'
import mk from '@/i18n/locales/mk.json'
import sq from '@/i18n/locales/sq.json'

const taskMail = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn(), unsubscribe: vi.fn() }))
vi.mock('@/services/taskMail.service', () => ({ taskMailService: taskMail }))
const push = vi.hoisted(() => vi.fn())
const route = vi.hoisted(() => ({ params: { lang: 'en' }, query: {} }))
vi.mock('vue-router', async (original) => ({ ...(await original()), useRouter: () => ({ push }), useRoute: () => route }))
const bell = vi.hoisted(() => ({ page: vi.fn(), list: vi.fn(), getUnreadCount: vi.fn(), markAsRead: vi.fn(), markAllAsRead: vi.fn() }))
vi.mock('@/services/notifications.service', () => ({ notificationsService: bell }))

const { onboardingStore } = await import('@/store/onboarding.store')
const AddTaskModal = (await import('@/components/dashboard/tables/AddTaskModal.vue')).default
const NotificationBell = (await import('@/components/dashboard/shell/NotificationBell.vue')).default
const TaskMailSetting = (await import('@/components/dashboard/settings/TaskMailSetting.vue')).default
const TaskMailOffPage = (await import('@/pages/TaskMailOffPage.vue')).default

function options(locale = 'en') {
  const i18n = createI18n({ legacy: false, locale, messages: { mk, sq, en } })
  return {
    plugins: [i18n],
    stubs: { teleport: true, Transition: false, RouterLink: true, 'router-link': true, AuthShell: { template: '<div><slot /></div>' } },
  }
}

beforeEach(() => {
  vi.resetAllMocks()
  onboardingStore.eventId = 'ev-1'
  bell.getUnreadCount.mockResolvedValue({ count: 0 })
})

describe('the choice on a task', () => {
  async function opened(task) {
    const modal = mount(AddTaskModal, { props: { open: false, task }, global: options() })
    await modal.setProps({ open: true })
    return modal
  }

  it('is one day before unless chosen, and waits for a deadline', async () => {
    const modal = await opened(null)
    expect(modal.find('[data-testid="task-remind"]').element.disabled).toBe(true)
    await modal.find('input.input').setValue('Cake')
    await modal.find('form').trigger('submit')
    expect(modal.emitted('submit')[0][0].remindDaysBefore).toBe(1)
  })

  it('shows what the task has, "none" included', async () => {
    const modal = await opened({ id: 't', title: 'Cake', dueDate: '2027-02-10T12:00:00', remindDaysBefore: 0 })
    const select = modal.find('[data-testid="task-remind"]')
    expect(select.element.disabled).toBe(false)
    expect(select.element.value).toBe('0')
    await select.setValue('7')
    await modal.find('form').trigger('submit')
    expect(modal.emitted('submit')[0][0].remindDaysBefore).toBe(7)
  })
})

describe('the bell', () => {
  const items = ['BEFORE', 'TODAY', 'OVERDUE'].map((kind) =>
    ({ id: kind, type: `TASK_${kind}`, title: 'Торта', message: '2027-02-10', isRead: true }))

  it.each([['mk', mk], ['sq', sq], ['en', en]])('says it in %s and leads to the tasks', async (locale, messages) => {
    bell.list.mockResolvedValue(items)
    const wrapper = mount(NotificationBell, { global: options(locale) })
    await wrapper.find('button.icon-btn').trigger('click')
    await flushPromises()

    const lines = wrapper.findAll('[data-testid="notification-text"]')
    expect(lines).toHaveLength(3)
    lines.forEach((line) => expect(line.text()).toContain('Торта'))
    expect(lines[0].text()).toContain('10')
    expect(lines[1].text()).toBe(messages.notifications.task.today.replace('{title}', 'Торта'))

    await lines[0].trigger('click')
    expect(push).toHaveBeenCalledWith({ name: 'dashboard.tasks', params: { lang: locale } })
    wrapper.unmount()
  })
})

describe('the mail setting', () => {
  async function shown() {
    const wrapper = mount(TaskMailSetting, { global: options() })
    await flushPromises()
    return wrapper
  }

  it('saves at once, and goes back when the server refuses', async () => {
    taskMail.get.mockResolvedValue({ enabled: true, available: true })
    taskMail.set.mockResolvedValueOnce({ enabled: false, available: true }).mockRejectedValueOnce(new Error('no'))
    const wrapper = await shown()
    const box = wrapper.find('[data-testid="task-mail-switch"]')

    await box.setValue(false)
    await flushPromises()
    expect(taskMail.set).toHaveBeenCalledWith('ev-1', false)
    expect(box.element.checked).toBe(false)

    await box.setValue(true)
    await flushPromises()
    expect(box.element.checked).toBe(false)
    expect(wrapper.find('[role="alert"]').exists()).toBe(true)
  })

  it('is off and explained without Premium', async () => {
    taskMail.get.mockResolvedValue({ enabled: true, available: false })
    const wrapper = await shown()
    const box = wrapper.find('[data-testid="task-mail-switch"]').element
    expect([box.checked, box.disabled]).toEqual([false, true])
    await wrapper.find('.packages').trigger('click')
    expect(wrapper.emitted('go-packages')).toHaveLength(1)
  })
})

describe('the page from the mail', () => {
  it('turns nothing off until the button is pressed', async () => {
    route.query = { token: 'tok' }
    taskMail.unsubscribe.mockResolvedValue('')
    const page = mount(TaskMailOffPage, { global: options() })
    await flushPromises()
    expect(taskMail.unsubscribe).not.toHaveBeenCalled()

    await page.find('[data-testid="task-mail-off"]').trigger('click')
    await flushPromises()
    expect(taskMail.unsubscribe).toHaveBeenCalledWith('tok')
    expect(page.text()).toContain(en.taskMailOff.doneTitle)
  })

  it('says so when the link lost its code', () => {
    route.query = {}
    const page = mount(TaskMailOffPage, { global: options() })
    expect(page.find('[data-testid="task-mail-off"]').exists()).toBe(false)
    expect(page.text()).toContain(en.taskMailOff.brokenTitle)
  })
})
