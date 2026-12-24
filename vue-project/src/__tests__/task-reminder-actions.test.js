import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import mk from '@/i18n/locales/mk.json'
import en from '@/i18n/locales/en.json'
import sq from '@/i18n/locales/sq.json'

/**
 * "Done" and "remind me tomorrow" under a task reminder, in both bells: the
 * event's (the owner's reminders) and the console's (the assignee's).
 */

const NOW = new Date().toISOString()

const notices = vi.hoisted(() => ({ items: [] }))
const notificationsService = vi.hoisted(() => ({
  page: vi.fn(),
  list: vi.fn(),
  getUnreadCount: vi.fn(async () => ({ count: 0 })),
  markAsRead: vi.fn(async () => ({})),
  markAllAsRead: vi.fn(async () => ({})),
}))
const tasks = vi.hoisted(() => ({
  list: vi.fn(),
  workspace: vi.fn(),
  updateStatus: vi.fn(),
  snooze: vi.fn(),
}))
const inbox = vi.hoisted(() => ({
  page: vi.fn(),
  unreadCount: vi.fn(async () => ({ data: { count: 0 } })),
  markRead: vi.fn(async () => undefined),
  markAllRead: vi.fn(async () => undefined),
}))
const push = vi.hoisted(() => vi.fn())

vi.mock('@/services/notifications.service', () => ({ notificationsService }))
vi.mock('@/services/tasks.service', () => ({ tasksService: tasks }))
vi.mock('@/services/workspaceInbox.service', async (original) => ({
  ...(await original()),
  workspaceInboxService: inbox,
}))
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }))

const { onboardingStore } = await import('@/store/onboarding.store')
const NotificationBell = (await import('@/components/dashboard/shell/NotificationBell.vue')).default
const WorkspaceNotificationBell = (await import('@/components/dashboard/shell/WorkspaceNotificationBell.vue')).default

function reminder(id, type, taskId, isRead = false) {
  return { id, type, taskId, title: `Задача ${id}`, message: '2027-02-10', isRead, createdAt: NOW }
}

function refusal(status) {
  return Object.assign(new Error(`HTTP ${status}`), { status })
}

function i18n(locale = 'mk') {
  return createI18n({ legacy: false, locale, messages: { mk, en, sq } })
}

async function openEventBell(locale) {
  onboardingStore.eventId = 'ev-1'
  const wrapper = mount(NotificationBell, { global: { plugins: [i18n(locale)] }, attachTo: document.body })
  await wrapper.find('button.icon-btn').trigger('click')
  await flushPromises()
  return wrapper
}

function rowOf(wrapper, text) {
  return wrapper.findAll('.panel-list li').find((li) => li.text().includes(text))
}

beforeEach(() => {
  vi.clearAllMocks()
  notices.items = [
    reminder('n1', 'TASK_TODAY', 't1'),
    reminder('n2', 'TASK_BEFORE', 't2'),
    reminder('n3', 'TASK_BEFORE', 't3'),
    reminder('n4', 'TASK_OVERDUE', 't4'),
    reminder('n5', 'TASK_TODAY', 't5'),
  ]
  notificationsService.list.mockImplementation(async () => notices.items.map((n) => ({ ...n })))
  tasks.list.mockResolvedValue({
    success: true,
    data: [
      { id: 't1', status: 'PENDING' },
      { id: 't2', status: 'IN_PROGRESS' },
      { id: 't3', status: 'DONE' },
      { id: 't4', status: 'PENDING' },
      // t5 was deleted
    ],
  })
  tasks.updateStatus.mockResolvedValue({ success: true, data: { id: 't1', status: 'DONE' } })
  tasks.snooze.mockResolvedValue({ success: true, data: { remindOn: '2027-02-11' } })
  inbox.page.mockResolvedValue({ success: true, data: { items: [], total: 0, unread: 0 } })
})

afterEach(() => {
  document.body.innerHTML = ''
})

describe("the event bell's task reminders", () => {
  it('offers both buttons only on an open task, before or on its day', async () => {
    const wrapper = await openEventBell()

    expect(tasks.list).toHaveBeenCalledWith('ev-1')
    expect(rowOf(wrapper, 'Задача n1').find('[data-testid="task-done"]').text()).toBe('Готово')
    expect(rowOf(wrapper, 'Задача n1').find('[data-testid="task-snooze"]').text()).toBe('Одложи')
    expect(rowOf(wrapper, 'Задача n2').find('[data-testid="task-done"]').exists()).toBe(true)
    // Done already, late (the tasks page handles it), deleted:
    for (const title of ['Задача n3', 'Задача n4', 'Задача n5']) {
      expect(rowOf(wrapper, title).find('[data-testid="task-done"]').exists()).toBe(false)
      expect(rowOf(wrapper, title).find('[data-testid="task-snooze"]').exists()).toBe(false)
    }
    wrapper.unmount()
  })

  it('"Готово" ticks the task off the way the tasks page does, marks the notice read and says so', async () => {
    const wrapper = await openEventBell()

    await rowOf(wrapper, 'Задача n1').find('[data-testid="task-done"]').trigger('click')
    await flushPromises()

    expect(tasks.updateStatus).toHaveBeenCalledWith('t1', { status: 'DONE' })
    expect(notificationsService.markAsRead).toHaveBeenCalledWith('n1')
    expect(rowOf(wrapper, 'Задача n1').find('[data-testid="task-action-note"]').text())
      .toBe('Задачата е означена како завршена.')
    expect(rowOf(wrapper, 'Задача n1').find('[data-testid="task-done"]').exists()).toBe(false)
    // The row's own click would open the tasks page; the buttons do not.
    expect(push).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('"Одложи" asks for tomorrow and says so', async () => {
    const wrapper = await openEventBell()

    await rowOf(wrapper, 'Задача n2').find('[data-testid="task-snooze"]').trigger('click')
    await flushPromises()

    expect(tasks.snooze).toHaveBeenCalledWith('t2')
    expect(tasks.updateStatus).not.toHaveBeenCalled()
    expect(notificationsService.markAsRead).toHaveBeenCalledWith('n2')
    expect(rowOf(wrapper, 'Задача n2').find('[data-testid="task-action-note"]').text())
      .toBe('Ќе ве потсетиме повторно утре.')
    wrapper.unmount()
  })

  it.each([
    [403, 'Немате дозвола да ја менувате оваа задача.'],
    [404, 'Оваа задача повеќе не постои.'],
    [409, 'Оваа задача е веќе завршена.'],
  ])('a %i is a line in the panel, and the buttons go', async (status, text) => {
    tasks.snooze.mockRejectedValue(refusal(status))
    const wrapper = await openEventBell()

    await rowOf(wrapper, 'Задача n1').find('[data-testid="task-snooze"]').trigger('click')
    await flushPromises()

    expect(rowOf(wrapper, 'Задача n1').find('[data-testid="task-action-note"]').text()).toBe(text)
    expect(rowOf(wrapper, 'Задача n1').find('[data-testid="task-snooze"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('a failure that may pass keeps the buttons for another try', async () => {
    tasks.updateStatus.mockRejectedValue(new Error('Network Error'))
    const wrapper = await openEventBell('en')

    await rowOf(wrapper, 'Задача n1').find('[data-testid="task-done"]').trigger('click')
    await flushPromises()

    expect(rowOf(wrapper, 'Задача n1').find('[data-testid="task-action-note"]').text())
      .toBe("That didn't work. Please try again.")
    expect(rowOf(wrapper, 'Задача n1').find('[data-testid="task-done"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('when the task list cannot be read, the buttons still show and the server decides', async () => {
    tasks.list.mockRejectedValue(new Error('down'))
    const wrapper = await openEventBell()

    expect(rowOf(wrapper, 'Задача n5').find('[data-testid="task-done"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('asks for no task list when no reminder can be acted on', async () => {
    notices.items = [reminder('n4', 'TASK_OVERDUE', 't4'), { ...reminder('n9', 'TASK_TODAY', null) }]
    const wrapper = await openEventBell()

    expect(tasks.list).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="task-done"]').exists()).toBe(false)
    wrapper.unmount()
  })
})

describe("the console bell's task reminders", () => {
  const ITEM = {
    id: 'w1',
    template: 'TASK_TODAY',
    params: { eventId: 'ev-1', taskId: 't1', taskTitle: 'Сала', eventName: 'Ана и Марко', days: 1 },
    createdAt: NOW,
    read: false,
  }

  async function openConsoleBell(items, workspace) {
    inbox.page.mockResolvedValue({ success: true, data: { items, total: items.length, unread: 1 } })
    tasks.workspace.mockResolvedValue({ success: true, data: workspace })
    const wrapper = mount(WorkspaceNotificationBell, { global: { plugins: [i18n()] }, attachTo: document.body })
    await wrapper.find('button').trigger('click')
    await flushPromises()
    return wrapper
  }

  it('"Готово" on an assigned task, then the notice is read', async () => {
    const wrapper = await openConsoleBell([{ ...ITEM }], [{ id: 't1', status: 'PENDING' }])

    await wrapper.find('[data-testid="task-done"]').trigger('click')
    await flushPromises()

    expect(tasks.updateStatus).toHaveBeenCalledWith('t1', { status: 'DONE' })
    expect(inbox.markRead).toHaveBeenCalledWith('w1')
    expect(wrapper.find('[data-testid="task-action-note"]').text()).toBe('Задачата е означена како завршена.')
    wrapper.unmount()
  })

  it('nothing to press on a task that is done, or that the person can no longer see', async () => {
    const wrapper = await openConsoleBell(
      [{ ...ITEM }, { ...ITEM, id: 'w2', params: { ...ITEM.params, taskId: 't2' } }],
      [{ id: 't1', status: 'DONE' }],
    )

    expect(wrapper.find('[data-testid="task-done"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="task-snooze"]').exists()).toBe(false)
    wrapper.unmount()
  })
})

describe('the words', () => {
  it.each([['mk', mk], ['sq', sq], ['en', en]])('are all there in %s', (_, messages) => {
    const words = messages.notifications.taskActions
    for (const key of ['done', 'snooze', 'snoozeHint', 'doneOk', 'snoozedOk', 'alreadyDone', 'gone', 'noRights', 'failed']) {
      expect(words[key], key).toBeTruthy()
    }
  })
})
