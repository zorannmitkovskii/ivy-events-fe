import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** US-05: the overview, the task list and the calendar agree on one event, from a suggestion to a finished task. */
const EVENT = '34343434-3434-3434-3434-343434343434'
const today = new Date()
const at = (days) => {
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + days)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T12:00:00`
}
const TEMPLATE = [
  { id: 't-1', title: 'Резервирај сала', date: at(0), status: 'PENDING', catchUp: false },
  { id: 't-2', title: 'Избери фотограф', date: at(-40), status: 'PENDING', catchUp: true },
]

test('a suggested task counts nowhere, an accepted one everywhere, a finished one stays counted', async ({ page }) => {
  let tasks = []
  const json = (body) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route('**/v1/api/**', (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace('/v1/api', '')
    const dated = tasks.filter((task) => !task.catchUp)
    if (path === `/events/${EVENT}`) return route.fulfill(json({ id: EVENT, name: 'Ана & Марко', categoryType: 'WEDDING', status: 'ACTIVE', date: '2027-06-12' }))
    if (path === '/events') return route.fulfill(json([{ id: EVENT, categoryType: 'WEDDING', status: 'ACTIVE' }]))
    if (path === '/tasks/upcoming') return route.fulfill(json(dated))
    if (path === '/tasks/completion-percent') {
      const done = tasks.filter((task) => task.status === 'DONE').length
      return route.fulfill(json({ percent: tasks.length ? done * 100 / tasks.length : 0, total: tasks.length, done, catchUp: tasks.length - dated.length }))
    }
    if (path === '/tasks') return route.fulfill(json(tasks))
    if (path === '/tasks/t-1/status') { tasks[0].status = request.postDataJSON().status; return route.fulfill(json(tasks[0])) }
    if (path.endsWith('/templates')) {
      if (request.method() === 'POST') tasks = structuredClone(TEMPLATE)
      return route.fulfill(json({ success: true, data: { asked: !tasks.length, active: true, parts: ['TASKS'], filled: [], options: [{ key: 'WEDDING', name: null, fits: true, categories: [], program: [], tasks: TEMPLATE.map(({ title, date }) => ({ title, date: date.slice(0, 10) })) }] } }))
    }
    if (path.endsWith('/calendar')) {
      return route.fulfill(json({ currency: 'MKD', items: dated.map((task) => ({ id: task.id, kind: 'TASK', title: task.title, day: task.date.slice(0, 10), done: task.status === 'DONE' })) }))
    }
    return route.fulfill(json({ success: true, data: null }))
  })
  await signIn(page, { userId: '12121212-1212-1212-1212-121212121212', eventId: EVENT, roles: ['AGENCY'] })
  const go = (path) => page.goto(`/mk/dashboard/events/${path}`)
  const card = page.locator('.stat-card', { hasText: 'Рокови оваа и следна недела' })

  await go('overview')
  await expect(page.getByTestId('no-deadlines')).toBeVisible()
  await expect(page.locator('main')).toContainText('Предложените задачи се бројат откако ќе ги додадете')
  await expect(card.locator('.stat-value')).toHaveText('0')
  await go('calendar')
  await expect(page.getByTestId('calendar-tasks-note')).toContainText('Предложените')
  await expect(page.getByTestId('calendar-list')).not.toContainText('Резервирај сала')

  await go('tasks')
  await page.getByTestId('plan-template').click()
  await expect(page.locator('tr.task-row')).toHaveCount(1)
  await expect(page.getByTestId('catch-up')).toContainText('Избери фотограф')

  await go('overview')
  await expect(card.locator('.stat-value')).toHaveText('1')
  await expect(page.locator('.task-item')).toContainText('Рок: денес')
  await expect(page.getByTestId('catch-up-note')).toContainText('1')
  await expect(page.locator('main')).toContainText('Завршени се 0% од задачите (0 од 2). Во бројот се и тие за надокнадување: 1.')

  await go('tasks')
  await page.locator('tr.task-row input[type=checkbox]').click()
  await expect(page.locator('tr.task-row')).toHaveClass(/row-done/)
  await page.reload()
  await expect(page.locator('.stat-done')).toContainText('1')

  await go('overview')
  await expect(card.locator('.stat-value')).toHaveText('1')
  await expect(card).toContainText('Завршени: 1')
  await expect(page.locator('.task-item')).toContainText('Завршено')
  await expect(page.locator('main')).toContainText('Завршени се 50% од задачите (1 од 2).')
  await go('calendar')
  await expect(page.getByTestId('calendar-list').locator('li.done')).toHaveCount(1)
})
