/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** The agency's calendar: filters, a term past midnight, and the way back from a task (AG-59). */

const EVENT = '8924484d-ff82-43f2-b8e2-405813312db9'
const person = { id: 'p1', name: 'Ивана Петрова' }
const entry = (id, kind, title, from, more = {}) =>
  ({ id, kind, eventId: EVENT, title, from, until: from, time: null, endTime: null, person, done: false, overdue: false, ...more })
const calendar = {
  viewer: 'OWNER', zone: 'Europe/Skopje', today: '2027-06-10', riskWindowDays: 30,
  events: [
    { eventId: EVENT, name: 'Ана и Марко', categoryType: 'WEDDING', status: 'ACTIVE', draft: false, cancelled: false },
    { eventId: 'e2', name: 'Нацрт', categoryType: 'WEDDING', status: 'DRAFT', draft: true, cancelled: false },
  ],
  entries: [
    entry('t0', 'TASK', 'Потврди мени', '2027-06-08', { overdue: true }),
    entry('t1', 'TASK', 'Распоред на маси', '2027-06-11'),
    entry('m1', 'MEETING', 'Дегустација', '2027-06-11', { time: '17:30:00' }),
    entry('p1', 'PAYMENT', 'Капар за сала', '2027-06-12'),
    entry(EVENT, 'EVENT', 'Ана и Марко', '2027-06-12', { time: '18:00:00' }),
    entry('b1', 'BOOKING', 'Бенд Ноќ', '2027-06-12', { until: '2027-06-13', time: '20:00:00', endTime: '02:00:00' }),
    entry('b2', 'BOOKING', 'Фото студио', '2027-06-12', { time: '12:00:00', endTime: '23:00:00' }),
    { ...entry('e2', 'EVENT', 'Нацрт', '2027-06-20'), eventId: 'e2' },
  ],
}
const tasks = {
  viewer: 'OWNER', riskWindowDays: 30, team: [person], events: [{ eventId: EVENT, name: 'Ана и Марко', active: true }],
  tasks: [{ id: 't1', eventId: EVENT, eventName: 'Ана и Марко', title: 'Распоред на маси', status: 'PENDING', priority: 'MEDIUM', dueAt: '2027-06-11T10:00:00', overdue: false, sortOrder: 0, assignee: person }],
}

for (const width of [1280, 375]) {
  test(`the calendar keeps its period on the way back (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 })
    await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
    await page.route('**/v1/api/**', (route) => {
      const path = new URL(route.request().url()).pathname
      const json = (data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data }) })
      if (path.endsWith('/agency/calendar')) return json(calendar)
      if (path.endsWith('/agency/tasks')) return json(tasks)
      return json(null)
    })
    await signIn(page, { userId: '11111111-1111-1111-1111-111111111111', roles: ['USER', 'AGENCY'] })
    await page.goto('/mk/agency/calendar')
    await expect(page.locator('.cal-day.is-today')).toHaveAttribute('data-day', '2027-06-10')
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/agency-calendar-${width}.png`, fullPage: true })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

    await page.getByRole('button', { name: 'Оваа недела' }).click()
    await page.getByTestId('filter-kind').selectOption('TASK')
    await expect(page.locator('.week-item')).toHaveCount(1)
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/agency-calendar-week-${width}.png`, fullPage: true })
    await page.locator('.week-open').click()
    await expect(page).toHaveURL(/\/mk\/agency\/tasks\?task=t1/)
    await page.goBack()
    await expect(page).toHaveURL(/view=week&kind=TASK/)
    await expect(page.locator('.week-item')).toHaveCount(1)
    await page.getByTestId('calendar-export-open').click()
    const [asked, file] = await Promise.all([
      page.waitForRequest((request) => request.url().includes('/agency/calendar/export')),
      page.waitForEvent('download'),
      page.getByTestId('calendar-export-go').click(),
    ])
    expect(Object.fromEntries(new URL(asked.url()).searchParams)).toEqual({ from: '2027-06-10', to: '2027-06-16', drafts: 'true', kind: 'TASK' })
    expect(file.suggestedFilename()).toBe('ivy-calendar-2027-06-10_2027-06-16.ics')
    await expect(page.getByTestId('calendar-export')).toHaveCount(0)
    await page.getByTestId('filter-kind').selectOption('')
    await expect(page.locator('.week-item').filter({ hasText: 'Бенд Ноќ' })).toHaveCount(1)
  })
}
