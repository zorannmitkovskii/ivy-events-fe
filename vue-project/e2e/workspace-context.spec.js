/* global process */
import { test, expect } from '@playwright/test'
import { fakeToken, signIn } from './support/session.js'

/** Whose work is on screen, and getting around an agency's work on a phone (AG-125). */

const USER_ID = '11111111-1111-1111-1111-111111111111'
const EVENT_ID = '8924484d-ff82-43f2-b8e2-405813312db9'

async function open(page, path, { roles = ['USER', 'AGENCY'], workspace = { agencyName: 'Агенција Бршлен', leadName: 'Ивана Илиева' } } = {}) {
  await page.route('**/v1/api/**', (route) => {
    const at = new URL(route.request().url()).pathname
    const json = (data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) })
    if (at.endsWith('/primary-organizer/workspace')) return json({ success: true, data: workspace })
    if (at.endsWith('/agencies/me') || at.endsWith('/agency/me')) return json({ success: true, data: { name: 'Агенција Бршлен' } })
    if (at.endsWith('/agency/search')) return json({ success: true, data: [{ kind: 'LEAD', id: 'l-1', title: 'Марија Клиент' }] })
    if (at.endsWith(`/events/${EVENT_ID}`)) return json({ id: EVENT_ID, name: 'Ана и Марко', categoryType: 'WEDDING', status: 'ACTIVE', date: '2027-06-12' })
    if (at.endsWith('/events') || at.endsWith('/events/workspace') || at.endsWith('/guests') || at.endsWith('/event-tables')) return json([])
    return json({ success: true, message: null, data: null })
  })
  await signIn(page, { userId: USER_ID, eventId: EVENT_ID, roles })
  await page.goto(path)
}

const strip = (page) => page.getByTestId('workspace-strip')
const fits = async (page) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)

test('inside an agency event the header names the agency, the event and who leads it', async ({ page }) => {
  await open(page, '/mk/dashboard/events/guests')
  await expect(strip(page)).toContainText('Агенција Бршлен')
  await expect(strip(page)).toContainText('Ана и Марко')
  await expect(strip(page)).toContainText('Одговорен: Ивана Илиева')
  await expect(page.locator('.roles').getByRole('link', { name: 'Агенција' })).toBeVisible()
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/strip.png` })
})

test('a couple sees a personal event and no agency', async ({ page }) => {
  await open(page, '/mk/dashboard/events/guests', { roles: ['USER'], workspace: null })
  await expect(strip(page)).toContainText('Личен настан')
  await expect(strip(page)).toContainText('Ана и Марко')
  await expect(page.getByTestId('strip-agency')).toHaveCount(0)
})

test('on a phone: guests, tasks, search and back to the list, without sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await open(page, '/mk/dashboard/events/guests')
  await expect(strip(page)).toContainText('Ана и Марко')
  await fits(page)
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/strip-phone.png` })

  await page.getByRole('button', { name: 'Отвори мени' }).click()
  await page.locator('.snav').getByRole('link', { name: 'Задачи' }).click()
  await expect(page).toHaveURL(/events\/tasks/)
  await fits(page)

  await page.locator('.wsearch-toggle').click()
  await page.getByRole('combobox').first().fill('Марија')
  await expect(page.getByRole('option')).toContainText('Марија Клиент')
  await fits(page)
  await page.locator('.wsearch-toggle').click()

  await page.getByTestId('strip-back').click()
  await expect(page).toHaveURL(/agency\/events/)
  await expect(page.getByTestId('new-event').or(page.getByRole('button', { name: /Нов настан/ })).or(page.getByRole('link', { name: /Нов настан/ })).first()).toBeVisible()
  await fits(page)
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/strip-list-phone.png` })
})

test('another account signing in from another tab takes this one to its own home', async ({ page, context }) => {
  await open(page, '/mk/agency/events')
  await expect(strip(page)).toBeVisible()
  const token = fakeToken({ sub: '22222222-2222-2222-2222-222222222222', roles: ['USER'] })
  await page.evaluate(() => sessionStorage.setItem('typed', 'x'))
  const other = await context.newPage()
  await other.route('**/*', (route) => route.fulfill({ contentType: 'text/html', body: '<p>x</p>' }))
  await other.goto(new URL('/other', page.url()).href)
  await page.evaluate(() => { window.staleMark = true })
  await other.evaluate((value) => localStorage.setItem('access_token', value), token)
  await expect.poll(() => page.evaluate(() => window.staleMark ?? false).catch(() => true)).toBe(false)
  expect(await page.evaluate(() => sessionStorage.getItem('typed'))).toBeNull()
})
