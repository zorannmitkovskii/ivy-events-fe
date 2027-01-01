/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** What a vendor has on Ivy, apart from what clients pay them (VD-73). */
for (const width of [1280, 390]) {
  test(`rights and use, unknown is not zero (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await signIn(page, { userId: '33333333-3333-3333-3333-333333333333', eventId: 'none', roles: ['VENDOR'], email: 'v@example.com' })
    await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
    await page.route('**/v1/api/**', (route) => {
      const at = new URL(route.request().url()).pathname.replace('/v1/api', '')
      const bare = (data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) })
      const ok = (data) => bare({ success: true, data })
      if (at === '/vendor-portal/me') return bare({ vendorId: 'v-1', slug: 'eho', name: 'Студио Ехо', type: 'PHOTOGRAPHY', capabilities: [], approvalStatus: 'APPROVED' })
      if (at === '/me/privileges') return ok([{ type: 'VENDOR', owner: true, privileges: ['vendor:overview', 'vendor:settings'] }])
      if (at === '/vendor-portal/plan') return ok({ vendorId: 'v-1', plan: 'BASIC', status: 'FREE_PERIOD', freeUntil: '2027-04-30T22:00:00Z', paidUntil: '2027-04-30T22:00:00Z', prices: [], history: [], documents: [] })
      if (at === '/vendor-portal/plan/rights') return ok([{ what: 'services', used: 45, limit: 40 }, { what: 'photos', used: 23, limit: null }, { what: 'team', used: null, limit: null }])
      return ok(null)
    })
    await page.goto('/mk/vendor/plan')
    const box = page.getByTestId('vendor-rights')
    await expect(box).toContainText('45 од 40')
    await expect(box).toContainText('Над границата, но сè останува')
    await expect(box).toContainText('23, без граница')
    await expect(box).toContainText('недостапно, без граница')
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1)
    if (process.env.SHOTS) await box.screenshot({ path: `${process.env.SHOTS}/rights-${width}.png` })
  })
}
