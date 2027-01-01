/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** A link that keeps itself fresh and can be taken back, or a file taken once (VD-72). */
for (const width of [1280, 390]) {
  test(`a subscription made and withdrawn, a period taken once (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await signIn(page, { userId: '33333333-3333-3333-3333-333333333333', eventId: 'none', roles: ['VENDOR'], email: 'v@example.com' })
    await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
    let path = null
    let asked = null
    await page.route('**/v1/api/**', (route) => {
      const url = new URL(route.request().url())
      const at = url.pathname.replace('/v1/api', '')
      const bare = (data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) })
      const ok = (data) => bare({ success: true, data })
      if (at === '/vendor-portal/me') return bare({ vendorId: 'v-1', slug: 'eho', name: 'Студио Ехо', type: 'PHOTOGRAPHY', capabilities: ['CALENDAR'], approvalStatus: 'APPROVED' })
      if (at === '/me/privileges') return ok([{ type: 'VENDOR', owner: true, privileges: ['vendor:overview', 'vendor:calendar'] }])
      if (at === '/vendor-portal/bookings') return bare([])
      if (at === '/vendor-portal/resources') return ok([{ id: 'r-1', name: 'Марко', kind: 'PERSON' }, { id: 'r-2', name: 'Камера 2', kind: 'EQUIPMENT' }])
      if (at.startsWith('/vendor-portal/availability/feed')) {
        if (route.request().method() === 'POST') path = '/v1/api/public/calendars/vendor/tajna.ics'
        if (route.request().method() === 'DELETE') path = null
        return ok({ path })
      }
      if (at === '/vendor-portal/availability/file') { asked = Object.fromEntries(url.searchParams); return route.fulfill({ status: 200, contentType: 'text/calendar', body: 'BEGIN:VCALENDAR' }) }
      if (at === '/vendor-portal/availability') return ok({ bookings: [], blocks: [] })
      return ok([])
    })
    await page.goto('/mk/vendor/calendar')
    const link = page.getByTestId('calendar-feed-link')
    await link.getByRole('button', { name: 'Направи линк' }).click()
    await expect(link.locator('input')).toHaveValue(/tajna\.ics$/)
    const file = page.getByTestId('calendar-file')
    await file.getByLabel('Од', { exact: true }).fill('2027-03-01')
    await file.getByLabel('До', { exact: true }).fill('2027-03-31')
    await file.getByLabel('Марко').check()
    const [saved] = await Promise.all([page.waitForEvent('download'), file.getByRole('button', { name: 'Преземи .ics' }).click()])
    expect(saved.suggestedFilename()).toBe('ivy-2027-03-01_2027-03-31.ics')
    expect(asked).toEqual({ from: '2027-03-01', to: '2027-03-31', resources: 'r-1' })
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/cal-file-${width}.png`, fullPage: true })
    await link.getByRole('button', { name: 'Повлечи го линкот' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Повлечи го линкот' }).click()
    await expect(link.getByRole('button', { name: 'Направи линк' })).toBeVisible()
    await expect(link.locator('input')).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1)
  })
}
