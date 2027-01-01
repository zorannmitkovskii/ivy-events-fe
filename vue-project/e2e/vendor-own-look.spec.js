/* global process, Buffer */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** A studio's own logo and button colour (VD-76). */
const LOGO = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="160" height="40"><rect width="160" height="40" fill="%23aa3322"/></svg>'
const PROFILE = { id: 'v-1', vendorId: 'v-1', name: 'Студио Ехо', type: 'PHOTOGRAPHY', city: 'Скопје', slug: 'eho', capabilities: ['GALLERY'], approvalStatus: 'APPROVED' }
const json = (route, data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) })

for (const theme of ['CLASSIC', 'GALLERY', 'STAGE', 'EDITORIAL']) {
  test(`visitors see the logo and the colour on ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.route('**/v1/api/**', (route) => {
      const at = new URL(route.request().url()).pathname.replace('/v1/api', '')
      return json(route, { success: true, data: at === '/public/microsite' ? { profile: { ...PROFILE, logoKey: LOGO }, theme, color: '#f2c14e', slug: 'eho', media: [], content: { hero: { title: 'Моменти' } }, sections: {} } : null })
    })
    await page.goto('/mk/s/eho')
    await expect(page.getByRole('img', { name: 'Студио Ехо' }).first()).toBeVisible()
    const button = page.locator('.hero .ms-button, .ms-button').first()
    await expect(button).toHaveCSS('background-color', 'rgb(242, 193, 78)')
    // Too light for white words: dark ones instead.
    await expect(button).toHaveCSS('color', 'rgb(31, 42, 36)')
    await expect(page.locator('.inquiry-form button[type=submit]')).toHaveCSS('background-color', 'rgb(242, 193, 78)')
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/own-${theme}.png` })
  })
}

test('the vendor sets a logo and a colour, and is warned about one too light', async ({ page }) => {
  const sent = []
  let settings = { theme: 'CLASSIC', published: true, sections: {}, slug: 'eho', content: {}, domainStatus: 'NONE', color: null, logoKey: null }
  await signIn(page, { userId: '33333333-3333-3333-3333-333333333333', eventId: 'none', roles: ['VENDOR'], email: 'v@example.com' })
  await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
  await page.route('**/v1/api/**', (route) => {
    const request = route.request()
    const at = new URL(request.url()).pathname.replace('/v1/api', '')
    if (at === '/vendor-portal/me') return json(route, PROFILE)
    if (at === '/vendor-portal/media') return json(route, [])
    if (at === '/me/privileges') return json(route, { success: true, data: [{ type: 'VENDOR', owner: true, privileges: ['vendor:overview', 'vendor:profile'] }] })
    if (at === '/vendor-portal/logo') { sent.push(request.method()); settings = { ...settings, logoKey: LOGO }; return route.fulfill({ status: 200 }) }
    if (at === '/vendor-portal/microsite/settings') { settings = { ...settings, ...request.postDataJSON() }; sent.push(settings.color) }
    return json(route, { success: true, data: at.startsWith('/vendor-portal/microsite/versions') ? [] : at.startsWith('/vendor-portal/microsite') ? settings : null })
  })
  await page.goto('/mk/vendor/microsite')
  const look = page.getByTestId('studio-look')
  await look.getByTestId('logo-file').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: Buffer.from('x') })
  await expect(look.getByRole('img', { name: 'Лого' })).toBeVisible()
  await look.getByTestId('own-color').fill('#fff3b0')
  await expect(look.getByTestId('color-weak')).toBeVisible()
  await look.getByTestId('own-color').fill('#aa3322')
  await expect(look.getByTestId('color-weak')).toHaveCount(0)
  await expect.poll(() => sent).toEqual(['PUT', '#fff3b0', '#aa3322'])
  if (process.env.SHOTS) await look.screenshot({ path: `${process.env.SHOTS}/own-edit.png` })
  // The address is the one under Ivy; a domain of one's own is not offered.
  await page.getByRole('tab').last().click()
  await expect(page.locator('.slug input')).toHaveValue('eho')
  await expect(page.getByText('Сопствен домен')).toHaveCount(0)
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/addr.png` })
})
