/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** The agency tries its colours on light and on dark, and sees where they are used (AG-113, AG-114). */
for (const width of [360, 1280]) {
  test(`the brand is seen before it is saved (${width})`, async ({ page }) => {
    let saved = null
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
    await page.route('**/v1/api/**', (route) => {
      const request = route.request()
      const path = new URL(request.url()).pathname.replace('/v1/api', '')
      const look = { senderName: 'Бела', logoKey: null, logoUrl: null, primaryColor: '#662244', accentColor: '#c9a227', surfaceColor: '#fff7f0', textColor: '#33111f', allowed: true }
      if (request.method() === 'PUT' && path === '/crm/agency/branding') saved = request.postDataJSON()
      const data = path === '/me/privileges' ? [{ type: 'AGENCY', owner: true, privileges: [] }]
        : path === '/crm/agency/branding' ? look : path === '/crm/leads' ? [] : null
      return route.fulfill({ json: { success: true, data } })
    })
    await signIn(page, { userId: '11111111-1111-1111-1111-111111111111', eventId: 'none', lang: 'mk', roles: ['AGENCY'] })
    await page.goto('/mk/agency/settings?tab=brand')

    await expect(page.getByTestId('brand-light')).toContainText('Бела')
    await expect(page.getByTestId('brand-warnings')).toContainText('темна подлога')
    await expect(page.getByTestId('brand-where')).toContainText('Клиентски простор')
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/brand-${width}.png`, fullPage: true })
    await page.getByRole('button', { name: 'Зачувај' }).click()
    await expect.poll(() => saved?.primaryColor).toBe('#662244')
  })
}
