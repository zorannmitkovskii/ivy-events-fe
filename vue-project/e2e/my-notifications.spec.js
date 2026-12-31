/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** Each member chooses how they alone are told (AG-58). */

const KINDS = ['ASSIGNMENT', 'SCHEDULE', 'DEADLINE', 'REQUEST', 'APPROVAL']

for (const width of [1280, 360]) {
  test(`a member chooses a daily summary and quiet hours (${width})`, async ({ page }) => {
    const saves = []
    let view = { chosen: false, timezone: 'Europe/Skopje', quietFrom: null, quietUntil: null, digestAt: '08:00:00',
      kinds: KINDS.map((kind) => ({ kind, bell: true, mail: 'NOW' })) }
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
    await page.route('**/v1/api/**', (route) => {
      const path = new URL(route.request().url()).pathname
      const json = (data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) })
      if (path.endsWith('/me/notification-settings')) {
        if (route.request().method() === 'GET') return json({ success: true, data: view })
        const body = route.request().postDataJSON()
        saves.push(body)
        if (body.quietUntil === '09:00') {
          return json({ success: false, message: 'x', data: { status: 422, errorCode: 'BR_VALIDATION_FAILED', message: 'x', validationErrors: { digestAt: 'x' } } }, 422)
        }
        view = { ...body, chosen: true }
        return json({ success: true, data: view })
      }
      if (path.endsWith('/v1/api/events')) return json([])
      return json({ success: true, message: null, data: null })
    })
    await signIn(page, { userId: '11111111-1111-1111-1111-111111111111', roles: ['USER', 'AGENCY_MEMBER'] })
    await page.goto('/mk/agency/settings?tab=notifications')

    await expect(page.getByTestId('never-chosen')).toBeVisible()
    await expect(page.getByTestId('digest-at')).toHaveCount(0)
    await page.getByTestId('mail-ASSIGNMENT').selectOption('DAILY')
    await expect(page.getByTestId('digest-at')).toHaveValue('08:00')
    await page.getByTestId('quiet').check()
    await page.getByTestId('quiet-from').fill('22:00')
    await page.getByTestId('quiet-until').fill('09:00')
    const save = page.locator('.mine button[type=submit]')
    await save.click()
    await expect(page.locator('.mine [role=alert]')).toContainText('паѓа во мирниот период')
    await page.getByTestId('quiet-until').fill('07:00')
    await save.click()
    await expect(page.locator('.mine [role=status]')).toContainText('Важи само за вас')
    await expect(page.getByTestId('never-chosen')).toHaveCount(0)
    expect(saves[1]).toMatchObject({ quietFrom: '22:00', quietUntil: '07:00', digestAt: '08:00', timezone: 'Europe/Skopje' })
    expect(saves[1].kinds[0]).toEqual({ kind: 'ASSIGNMENT', bell: true, mail: 'DAILY' })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/my-notifications-${width}.png`, fullPage: true })
  })
}
