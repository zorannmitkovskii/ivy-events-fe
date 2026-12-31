/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** AG-62: one task worked on from the list and the board, alone and by two people at once. */
const EVENT = '34343434-3434-3434-3434-343434343434'
const ME = '12121212-1212-1212-1212-121212121212'
const MAJA = '56565656-5656-5656-5656-565656565656'
const PEOPLE = [{ id: ME, name: 'Ивана' }, { id: MAJA, name: 'Маја' }]

const fresh = () => [
  { id: 't-1', eventId: EVENT, type: 'TASK', title: 'Потврди кетеринг', description: 'Старо', date: '2020-01-01T12:00:00', status: 'PENDING', priority: 'HIGH', sortOrder: 1, assigneeUserId: ME, checklist: [{ text: 'Мени', done: false }], revision: 3, remindDaysBefore: 1 },
  { id: 't-2', eventId: EVENT, type: 'TASK', title: 'Сала', date: '2099-01-01T12:00:00', status: 'PENDING', priority: 'LOW', sortOrder: 2, assigneeUserId: MAJA, checklist: [], revision: 0, remindDaysBefore: 1 },
  { id: 't-3', eventId: EVENT, type: 'TASK', title: 'Готово одамна', date: '2020-01-01T12:00:00', status: 'DONE', priority: 'LOW', sortOrder: 1, checklist: [], revision: 0, remindDaysBefore: 1 },
]

async function open(page, state, { board = false } = {}) {
  await page.addInitScript((asBoard) => {
    localStorage.setItem('cookie_consent', 'declined')
    localStorage.setItem('cookie_consent_version', '2')
    localStorage.setItem('ivy.tasks.view', asBoard ? 'board' : 'table')
  }, board)
  await page.route('**/v1/api/**', (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace('/v1/api', '')
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    const changed = () => json({ success: false, data: { status: 409, errorCode: 'CONFLICT_TASK_CHANGED', detail: 'Некој друг' } }, 409)
    const one = state.tasks.find((task) => path.includes(task.id))
    if (path === '/tasks') return json(state.tasks)
    if (path.endsWith('/task-board/assignable')) return json({ success: true, data: PEOPLE })
    if (/^\/tasks\/t-\d$/.test(path)) {
      if (request.method() === 'GET') return json(one)
      const body = request.postDataJSON()
      state.saves.push(body)
      if (body.revision !== undefined && body.revision !== one.revision) return changed()
      const { noDate, revision, ...fields } = body
      Object.assign(one, fields, noDate ? { date: null } : {}, { revision: one.revision + 1 })
      return json(one)
    }
    if (path.endsWith('/move')) {
      state.moves.push(request.postDataJSON())
      if (state.refuseMoves) return changed()
      Object.assign(one, { status: request.postDataJSON().status, revision: one.revision + 1 })
      return json({ success: true, data: {} })
    }
    if (path.endsWith('/assignee')) { one.assigneeUserId = request.postDataJSON().assigneeUserId; return json({ success: true, data: {} }) }
    if (path === `/events/${EVENT}`) return json({ id: EVENT, name: 'Ана & Марко', categoryType: 'WEDDING', status: 'ACTIVE', date: '2027-06-12', agencyEvent: true })
    if (path === '/events') return json([{ id: EVENT, categoryType: 'WEDDING', status: 'ACTIVE' }])
    return json({ success: true, data: null })
  })
  await signIn(page, { userId: ME, eventId: EVENT, roles: ['AGENCY'] })
  await page.goto('/mk/dashboard/events/tasks')
}

const state = (more) => ({ tasks: fresh(), saves: [], moves: [], ...more })
const shot = (page, name) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/${name}.png` })

test('a task is given out, split into steps and found under Mine', async ({ page }) => {
  const s = state()
  await open(page, s)
  const row = page.locator('tr.task-row', { hasText: 'Потврди кетеринг' })
  await expect(row).toContainText('Одговорен: Ивана')
  await expect(row).toContainText('0 од 1 чекори')
  await expect(row).toContainText('Задоцнета')
  await expect(page.locator('tr.task-row', { hasText: 'Готово одамна' })).not.toContainText('Задоцнета')

  await page.getByTestId('tasks-mine').click()
  await expect(page.locator('tr.task-row')).toHaveCount(1)

  await row.locator('.task-name').click()
  const dialog = page.locator('.ivy-modal')
  await dialog.locator('.steps li input[type=checkbox]').check()
  await dialog.getByTestId('step-new').fill('Договор')
  await dialog.getByTestId('step-add').click()
  await dialog.getByTestId('step-new').fill('Аванс')
  await shot(page, 'task-dialog')
  await dialog.getByTestId('task-assignee').selectOption(MAJA)
  await dialog.getByTestId('task-save').click()
  await expect(dialog).toHaveCount(0)
  expect(s.saves[0].checklist).toEqual([{ text: 'Мени', done: true }, { text: 'Договор', done: false }, { text: 'Аванс', done: false }])
  await expect(page.locator('tr.task-row')).toHaveCount(0)
  await page.getByTestId('tasks-all').click()
  await expect(row).toContainText('Одговорен: Маја')
  await expect(row).toContainText('1 од 3 чекори')
})

test('two people on one task: the second is told, and chooses', async ({ page }) => {
  const s = state()
  await open(page, s)
  await page.locator('tr.task-row', { hasText: 'Потврди кетеринг' }).locator('.task-name').click()
  const dialog = page.locator('.ivy-modal')
  Object.assign(s.tasks[0], { title: 'Кетеринг од Маја', revision: 4 })
  await dialog.locator('textarea').fill('Мојата белешка')
  await dialog.getByTestId('task-save').click()

  const warning = dialog.getByTestId('task-conflict')
  await expect(warning).toContainText('Кетеринг од Маја')
  await expect(dialog.locator('textarea')).toHaveValue('Мојата белешка')
  await shot(page, 'task-conflict')
  expect(s.tasks[0].description).toBe('Старо')

  await page.getByTestId('conflict-overwrite').click()
  await expect(dialog).toHaveCount(0)
  expect(s.tasks[0].description).toBe('Мојата белешка')

  await page.locator('tr.task-row', { hasText: 'Потврди кетеринг' }).locator('.task-name').click()
  Object.assign(s.tasks[0], { title: 'Пак сменето', revision: 9 })
  await dialog.getByTestId('task-save').click()
  await page.getByTestId('conflict-take').click()
  await expect(warning).toHaveCount(0)
  await expect(dialog.locator('input.input').first()).toHaveValue('Пак сменето')
})

test('a card moved to Done is done in the list too; a refused one goes back', async ({ page }) => {
  const s = state()
  await open(page, s, { board: true })
  const done = page.locator('.col[data-status=DONE]')
  const card = page.locator('.card[data-task=t-1]')
  await expect(card).toContainText('Задоцнета')
  await card.dragTo(done)
  await expect(done.locator('[data-task=t-1]')).toBeVisible()
  await expect(card).not.toContainText('Задоцнета')
  expect(s.moves[0]).toMatchObject({ status: 'DONE', from: 'PENDING' })
  await shot(page, 'task-board')

  s.refuseMoves = true
  await page.locator('.card[data-task=t-2]').dragTo(done)
  await expect.poll(() => s.moves.length).toBe(2)
  await expect(page.locator('.col[data-status=PENDING] [data-task=t-2]')).toBeVisible()
  await expect(page.getByText('Некој друг ја смени задачата во меѓувреме')).toBeVisible()

  await page.getByRole('button', { name: 'Табела' }).click()
  await expect(page.locator('tr.task-row', { hasText: 'Потврди кетеринг' })).toHaveClass(/row-done/)
})

test('the dialog fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 760 })
  await open(page, state())
  await page.locator('tr.task-row', { hasText: 'Потврди кетеринг' }).locator('.task-name').click()
  await expect(page.getByTestId('task-steps')).toBeVisible()
  expect(await page.locator('.ivy-modal').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await page.getByTestId('task-steps').scrollIntoViewIfNeeded()
  await shot(page, 'task-dialog-375')
})

test('a task waits for another one and is counted from the day of the event', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 900 })
  const s = state()
  await open(page, s)
  await page.getByText('Потврди кетеринг').click()
  await page.getByTestId('after-add').selectOption('t-2')
  await expect(page.getByTestId('task-after')).toContainText('Сала · не е завршена')
  await page.getByTestId('due-counted').check()
  await page.getByTestId('due-days').fill('14')
  await shot(page, 'task-after-360')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.getByTestId('task-save').click()
  await expect(page.getByTestId('task-waits')).toHaveText('Чека на: Сала')
  expect(s.saves.at(-1)).toMatchObject({ afterTasks: ['t-2'], daysFromEvent: -14 })

  // Back to a date of its own: it no longer follows the event.
  await page.getByText('Потврди кетеринг').click()
  await expect(page.getByTestId('due-days')).toHaveValue('14')
  await page.getByTestId('due-counted').uncheck()
  await page.getByTestId('task-save').click()
  await expect(page.getByTestId('task-save')).toHaveCount(0)
  expect(s.saves.at(-1)).toMatchObject({ fixedDate: true })
  expect(s.saves.at(-1).daysFromEvent).toBeUndefined()
})
