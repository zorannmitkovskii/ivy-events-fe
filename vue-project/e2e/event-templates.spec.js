/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** AG-64: an event starts from a template, and is kept as one. */
const EVENT = '34343434-3434-3434-3434-343434343434'
const TASKS = [
  { id: 't-1', eventId: EVENT, type: 'TASK', title: 'Резервирајте простор', date: '2099-01-01T12:00:00', status: 'PENDING', priority: 'HIGH', sortOrder: 1, checklist: [], revision: 0 },
]

for (const width of [360, 1280]) {
  test(`a template is chosen in parts, then the event is kept as one (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
    let applied = null
    let kept = null
    await page.route('**/v1/api/**', (route) => {
      const request = route.request()
      const path = new URL(request.url()).pathname.replace('/v1/api', '')
      const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
      const data = (body) => json({ success: true, data: body })
      if (path === '/tasks') return json(applied ? TASKS : [])
      if (path.endsWith('/templates/keepable')) return data({ leftOut: 1, categories: ['VENUE'], program: [{ id: 'p-1', time: '18:00', text: 'Пречек' }], tasks: [{ id: 't-1', title: 'Резервирајте простор', days: -60 }] })
      if (path.endsWith('/templates/keep')) { kept = request.postDataJSON(); return data({ id: 'b', name: kept.name, version: 1 }) }
      if (path.endsWith('/templates')) {
        if (request.method() === 'POST') { applied = request.postDataJSON(); return data({ asked: false }) }
        return data({ asked: !applied, active: true, parts: ['TASKS', 'BUDGET', 'AGENDA'], filled: [], options: [
          { key: 'BIRTHDAY', name: null, fits: true, tasks: [{ title: 'Резервирајте простор', date: '2099-01-01' }], categories: ['VENUE', 'CATERING', 'DECOR'], program: [{ time: '18:00', text: 'Пречек' }] },
          { key: 'CORPORATE', name: null, fits: false, tasks: [], categories: ['VENUE'], program: [] }] })
      }
      if (path === `/events/${EVENT}`) return json({ id: EVENT, name: 'Роденден', categoryType: 'BIRTHDAY', status: 'ACTIVE', date: '2099-06-12', agencyEvent: true })
      return data(null)
    })
    await signIn(page, { userId: '12121212-1212-1212-1212-121212121212', eventId: EVENT, lang: 'mk', roles: ['AGENCY'] })
    await page.goto('/mk/dashboard/events/tasks')
    await expect(page.getByTestId('plan-pick')).toHaveValue('BIRTHDAY')
    await expect(page.getByTestId('task-plan')).toContainText('Задачи: 1')
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/template-${width}.png`, fullPage: true })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await page.getByTestId('plan-part-AGENDA').uncheck()
    await page.getByTestId('plan-template').click()
    await expect(page.getByTestId('task-plan')).toHaveCount(0)
    expect(applied).toEqual({ template: 'BIRTHDAY', parts: ['TASKS', 'BUDGET'] })

    await page.getByTestId('keep-template').click()
    await expect(page.getByTestId('keep-left-out')).toContainText('1')
    await page.getByTestId('keep-program').locator('summary').click()
    await page.getByLabel('18:00 Пречек').uncheck()
    await page.getByTestId('keep-name').fill('Наш роденден')
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/keep-${width}.png` })
    await page.getByTestId('keep-save').click()
    await expect(page.getByTestId('keep-save')).toHaveCount(0)
    expect(kept).toEqual({ name: 'Наш роденден', tasks: ['t-1'], program: [], categories: ['VENUE'] })
  })
}
