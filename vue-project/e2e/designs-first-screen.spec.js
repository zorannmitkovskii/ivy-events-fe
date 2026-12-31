import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'

/** The first designs are on the first screen of a phone, and a choice survives an example (R30-09). */

const OCCASIONS = { bday: 'BIRTHDAY', kids: 'BIRTHDAY', corp: 'CORPORATE', prom: 'PROM', grad: 'GRADUATION' }
// Read as text: the list itself needs the site's build.
const styles = readFileSync(new URL('../src/config/designStyles.js', import.meta.url), 'utf8')
const templates = [...styles.matchAll(/^ {2}'([a-z0-9-]+)': '/gm)].map(([, id]) => ({
  id, name: id, path: `invitations/${id}`, eventCategory: OCCASIONS[id.split('-')[0]] || 'WEDDING',
}))

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route(/\/(public|v1\/api)\//, (route) => {
    const path = new URL(route.request().url()).pathname
    if (path.includes('invitation-templates')) return route.fulfill({ json: templates })
    if (path.includes('/packages/')) return route.fulfill({ json: [{ id: 'p1', packageType: 'INV_BASIC', packageCategory: 'WEDDING', name: 'Basic', price: 2999, currency: 'MKD' }] })
    return route.fulfill({ json: { success: true, data: [] } })
  })
})

for (const address of ['designs', 'designs/wedding', 'designs/birthday', 'designs/corporate', 'designs/prom', 'designs/graduation']) {
  test(`${address}: the first card starts above 520 px`, async ({ page }, info) => {
    await page.goto(`/mk/${address}`)
    const card = page.locator('.design').first()
    await expect(card).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: info.outputPath('first.png') })
    expect((await card.boundingBox()).y).toBeLessThan(520)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  })
}

test('the styles open with the keyboard; package, style and place are there after an example', async ({ page }) => {
  await page.goto('/mk/designs/wedding')
  await page.locator('[data-package="basic"]').click()
  await page.getByTestId('more-filters').focus()
  await page.keyboard.press('Enter')
  const style = page.locator('[data-style]:not([data-style=""])').first()
  await style.focus()
  await page.keyboard.press('Enter')
  await expect(style).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('filters-chosen')).toContainText('1')

  const card = page.locator('.design').nth(3)
  await card.scrollIntoViewIfNeeded()
  const before = await page.evaluate(() => window.scrollY)
  const address = page.url()
  await card.locator('.paper a').click()
  await expect(page).not.toHaveURL(address)
  await page.goBack()
  await expect(page).toHaveURL(address)
  await expect(page.locator('[data-package="basic"]')).toHaveAttribute('aria-pressed', 'true')
  await expect(style).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(async () => Math.abs(await page.evaluate(() => window.scrollY) - before)).toBeLessThan(40)
})
