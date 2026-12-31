/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** The menu by table: what was chosen, who has not said, and what to watch out for (AG-101). */

const EVENT_ID = '8924484d-ff82-43f2-b8e2-405813312db9'
const REPORT = {
  eventName: 'Ана и Марко', eventDate: '2027-06-12', generatedAt: '2026-12-31T10:00:00', names: true, dishes: false,
  counts: { byDish: {}, byDiet: { VEGAN: 2, NO_RESTRICTIONS: 3 }, adults: 7, children: 1, babies: 0, undecided: 3, meals: 8 },
  byTable: [
    { table: '—', meals: 1, adults: 1, children: 0, babies: 0, choices: {}, unknown: 1, guests: ['Вера'] },
    { table: '10', meals: 2, adults: 2, children: 0, babies: 0, choices: { NO_RESTRICTIONS: 2 }, unknown: 0, guests: ['Иван'] },
    { table: '7', meals: 5, adults: 4, children: 1, babies: 0, choices: { VEGAN: 2, NO_RESTRICTIONS: 1 }, unknown: 2, guests: ['Ана'] },
  ],
  exceptions: [
    { guestName: 'Ана', table: '7', kind: 'Алергија', detail: 'Ореви' },
    { guestName: 'Вера', table: '—', kind: 'Без маса', detail: 'Не е распореден' },
  ],
}

async function open(page, report) {
  await page.route('**/v1/api/**', (route) => {
    const path = new URL(route.request().url()).pathname
    const json = (status, data) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) })
    if (path.endsWith('.pdf')) return route.fulfill({ status: 200, contentType: 'application/pdf', body: '%PDF-1.4' })
    if (path.endsWith('/catering-report')) return report ? json(200, { success: true, data: report }) : json(403, { success: false, data: null })
    if (path.endsWith('/catering')) return json(400, { success: false, message: 'x', data: { status: 400 } })
    if (path.endsWith('/events/workspace')) return json(200, [])
    return json(200, { success: true, message: null, data: null })
  })
  await signIn(page, { userId: '11111111-1111-1111-1111-111111111111', eventId: EVENT_ID, roles: ['USER'] })
  await page.goto('/mk/dashboard/events/catering')
}

test('each table shows its people, their choices and how many have not said', async ({ page }) => {
  await open(page, REPORT)
  const rows = page.getByTestId('menu-table')
  await expect(rows).toHaveCount(3)
  await expect(rows.nth(0)).toContainText('7')
  await expect(rows.nth(0)).toContainText('Веганска 2, Без посебни барања 1')
  await expect(rows.nth(1).getByRole('rowheader')).toHaveText('10')
  await expect(rows.nth(2)).toContainText('Без маса')
  await expect(page.getByTestId('menu-meals')).toHaveText('8')
  await expect(page.getByTestId('menu-unknown')).toHaveText('3')
  await expect(page.getByTestId('menu-requests').locator('li')).toHaveCount(1)
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/menu-report.png`, fullPage: true })

  const download = page.waitForEvent('download')
  await page.getByTestId('menu-pdf').click()
  expect((await download).suggestedFilename()).toBe('menu.pdf')
})

test('without permission for the guests there are tables and no names', async ({ page }) => {
  await open(page, {
    ...REPORT, names: false, byTable: REPORT.byTable.map((line) => ({ ...line, guests: [] })),
    exceptions: [{ guestName: null, table: '7', kind: 'Алергија', detail: 'Ореви' }],
  })
  await expect(page.getByTestId('menu-requests')).toContainText('7: Ореви')
  await expect(page.getByText('Имињата на гостите ги гледа само организаторот.')).toBeVisible()
})

test('who may not read the menu sees the page as before', async ({ page }) => {
  await open(page, null)
  await expect(page.getByText('Сè уште немате резервирано ресторан.', { exact: false })).toBeVisible()
  await expect(page.getByTestId('menu-report')).toHaveCount(0)
})

test('on a phone the tables fit the screen', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await open(page, REPORT)
  await expect(page.getByTestId('menu-table').first()).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/menu-report-phone.png`, fullPage: true })
})
