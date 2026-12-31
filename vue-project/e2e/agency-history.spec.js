/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** The owner reads who changed what in the agency (AG-56). */

const USER = '11111111-1111-1111-1111-111111111111'
const row = (id, action, more) => ({ id, at: '2026-12-31T08:05:00Z', actor: 'Ивана Петрова', bySystem: false, action, values: {}, people: {}, ...more })
const ROWS = [
  row('a', 'EVENT_TEAM_MEMBER_SET', { kind: 'PERMISSION', eventName: 'Ана и Марко', values: { work: 'GUEST_MANAGER' }, people: { member: 'Петар Илиев' } }),
  row('b', 'EVENT_STATUS_CHANGED', { kind: 'STATUS', eventName: 'Ана и Марко', values: { from: 'COMPLETED', to: 'ARCHIVED' } }),
  row('c', 'CRM_MILESTONE_PART_PAID', { kind: 'FINANCE', values: { amount: '30000', outstanding: '50000' } }),
]

for (const width of [1280, 375]) {
  test(`the history is read and narrowed by kind (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
    await page.route('**/v1/api/**', (route) => {
      const url = new URL(route.request().url())
      const json = (data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) })
      if (url.pathname.endsWith('/agency/history')) {
        const kind = url.searchParams.get('kind')
        const content = ROWS.filter((one) => !kind || one.kind === kind)
        return json({ success: true, data: { content, totalElements: content.length } })
      }
      if (url.pathname.endsWith('/analytics/agency/events')) return json({ success: true, data: { rows: [{ id: 'e1', name: 'Ана и Марко' }] } })
      return json({ success: true, message: null, data: null })
    })
    await signIn(page, { userId: USER, roles: ['USER', 'AGENCY'] })
    await page.goto('/mk/agency/settings?tab=history')
    await expect(page.getByTestId('history-row')).toHaveCount(3)
    await expect(page.getByTestId('history-row').first()).toContainText('За: Петар Илиев')
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/agency-history-${width}.png`, fullPage: true })
    await page.getByTestId('history-kind').selectOption('FINANCE')
    await expect(page.getByTestId('history-row')).toHaveCount(1)
    await expect(page.getByTestId('history-row')).toContainText('Износ: 30.000')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  })
}
