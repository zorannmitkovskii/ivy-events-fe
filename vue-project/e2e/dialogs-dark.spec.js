import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** AD-21: the shared dialog follows the dark theme; it stayed white under light text. */
test('the guest dialog can be read in the dark theme', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('cookie_consent', 'rejected')
    localStorage.setItem('ivy-theme', 'dark')
  })
  await page.route('**/v1/api/**', (route) => {
    const path = new URL(route.request().url()).pathname
    const body = path.endsWith('/event-tables') || path.endsWith('/events') ? [] : { success: true, data: null }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
  })
  await signIn(page, { userId: '12121212-1212-1212-1212-121212121212', eventId: '13131313-1313-1313-1313-131313131313', lang: 'mk', roles: ['USER'] })
  await page.goto('/mk/dashboard/events/guests?action=add')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  for (const part of [dialog, dialog.locator('input.input').first()]) {
    const [r, g, b] = await part.evaluate((el) => {
      for (let at = el; at; at = at.parentElement) {
        const colour = getComputedStyle(at).backgroundColor.match(/[\d.]+/g).map(Number)
        if (colour[3] !== 0) return colour
      }
      return [255, 255, 255]
    })
    expect(Math.max(r, g, b)).toBeLessThan(90)
  }
  if (process.env.SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.SHOTS}/dialog-dark.png` }) }
})
