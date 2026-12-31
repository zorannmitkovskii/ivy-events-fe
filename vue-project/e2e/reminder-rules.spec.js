/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** The agency's own task reminders: set, previewed, paused, and only a failed one sent again (AG-65). */

const ANA = { id: 'a1', name: 'Ана Петрова' }
const row = (id, status, reason = null) => ({ id, rule: 'Три дена пред', task: `Задача ${id}`, eventName: 'Ана и Марко', to: ANA.name, dueDate: '2027-02-13', at: '2027-02-10T08:00:00Z', status, reason })

for (const width of [1280, 360]) {
  test(`the owner adds a rule, sees its next run and repeats a failed reminder (${width})`, async ({ page }) => {
    const saved = []
    let rules = []
    let history = [row('1', 'SENT'), row('2', 'SKIPPED', 'NO_ACCESS'), row('3', 'FAILED', 'MAIL')]
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
    await page.route('**/v1/api/**', (route) => {
      const path = new URL(route.request().url()).pathname
      const method = route.request().method()
      const json = (data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, message: null, data }) })
      if (path.includes('/crm/task-reminders')) {
        if (path.endsWith('/retry')) {
          history = history.map((one) => (path.includes('/3/') && one.id === '3' ? { ...one, status: 'WAITING', reason: null } : one))
          return json(history)
        }
        if (path.endsWith('/history')) return json(history)
        if (path.endsWith('/paused')) rules = rules.map((one) => ({ ...one, paused: true, next: null }))
        else if (method === 'POST') {
          saved.push(route.request().postDataJSON())
          rules = [{ id: 'r1', paused: false, ...saved.at(-1), next: { at: '2027-02-12T08:00:00Z', count: 7, tasks: [{ title: 'Торта', eventName: 'Ана и Марко', to: ANA.name }, { title: 'Цвеќе', eventName: 'Ана и Марко', to: null }] } }]
        }
        return json({ rules, team: [ANA], timezone: 'Europe/Skopje' })
      }
      return path.endsWith('/v1/api/events') ? route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }) : json(null)
    })
    await signIn(page, { userId: '11111111-1111-1111-1111-111111111111', roles: ['USER', 'AGENCY'] })
    await page.goto('/mk/agency/settings?tab=reminders')

    await page.getByTestId('rule-new').click()
    await page.locator('button[form=rule-form]').click()
    await expect(page.locator('#rule-form [role=alert]')).toContainText('Напишете име')
    await page.getByTestId('rule-name').fill('Три дена пред')
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/rule-form-${width}.png` })
    await page.locator('button[form=rule-form]').click()
    await expect(page.getByTestId('rule-next')).toContainText('Следно: 12.02.2027, 09:00')
    await expect(page.getByTestId('rule-next')).toContainText('Цвеќе · Ана и Марко → нема никој')
    await expect(page.getByTestId('rule-next')).toContainText('и уште 5')
    expect(saved[0]).toEqual({ name: 'Три дена пред', daysFromDue: -3, sendAt: '09:00', recipient: 'ASSIGNEE', status: null, assigneeId: null })

    await expect(page.getByTestId('delivery')).toHaveCount(3)
    await expect(page.getByTestId('delivery-retry')).toHaveCount(1)
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/rules-${width}.png`, fullPage: true })
    await expect(page.locator('#rule-form')).toHaveCount(0)
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/rules-${width}.png`, fullPage: true })
    await page.getByTestId('delivery-retry').click()
    await expect(page.getByTestId('delivery-retry')).toHaveCount(0)
    await expect(page.getByTestId('delivery').nth(2)).toContainText('Е-поштата чека')
    await page.getByRole('button', { name: 'Паузирај' }).click()
    await expect(page.getByTestId('rule')).toContainText('паузирано')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  })
}
