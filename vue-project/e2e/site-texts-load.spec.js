import { test, expect } from '@playwright/test'
import { stubPackages } from './support/packages.js'

/** WEB-02: a public page is whole without the texts of the panels, in every language; they come when a panel page is opened. */
const PAGES = ['', '/packages', '/pricing', '/qr-galerija', '/raspored-po-masi', '/za-agencii', '/faq', '/about', '/terms', '/privacy', '/contact', '/designs', '/designs/wedding']

for (const lang of ['mk', 'en', 'sq']) {
  test(`${lang}: no public page waits for the whole language file or misses a text`, async ({ page }) => {
    test.setTimeout(90_000)
    const missing = []
    page.on('console', (m) => { if (/\[intlify\]/.test(m.text())) missing.push(`${page.url()} ${m.text()}`) })
    await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
    await stubPackages(page)
    await page.route('**/src/i18n/locales/*.json*', (route) => route.abort())
    for (const path of PAGES) {
      await page.goto(`/${lang}${path}`)
      await expect(page.locator('h1').first(), path).toBeVisible({ timeout: 15000 })
      // To the end, so that what is drawn late is asked for too.
      await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 1500) { window.scrollTo(0, y); await new Promise((done) => setTimeout(done, 40)) } })
    }
    expect(missing).toEqual([])
  })
}

test('a text that is not there brings the whole file, and then shows', async ({ page }) => {
  await stubPackages(page)
  const asked = []
  page.on('request', (r) => { if (/locales\/mk\.json/.test(r.url())) asked.push(r.url()) })
  await page.goto('/mk')
  await expect(page.locator('h1').first()).toBeVisible()
  expect(asked).toEqual([])
  const shown = await page.evaluate(async () => {
    const { default: i18n } = await import('/src/i18n/index.js')
    const before = i18n.global.t('adminOverview.title')
    await new Promise((done) => setTimeout(done, 2500))
    return [before, i18n.global.t('adminOverview.title')]
  })
  expect(asked.length).toBeGreaterThan(0)
  expect(shown[0]).toBe('adminOverview.title')
  expect(shown[1]).not.toBe('adminOverview.title')
})
