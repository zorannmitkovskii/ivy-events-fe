import { test, expect } from '@playwright/test'

/** The home page's own links and menus (UI/UX tasks 05–07 and the header). */
test.beforeEach(async ({ page }) => {
  await page.route('**/public/packages/category/*', (route) => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify([{ id: '1', packageType: 'INV_BASIC', name: 'BASIC', price: route.request().url().endsWith('PROM') ? 1490 : 2999, currency: 'MKD', features: [] }]),
  }))
})

test('the occasion chosen in the hero leads to its designs, example and price', async ({ page }) => {
  await page.goto('/mk')
  await expect(page.getByTestId('hero-price')).toContainText('2.999')
  await page.locator('[data-track=home-occasion-prom]').click()
  await expect(page.getByTestId('hero-price')).toContainText('1.490')
  await expect(page.getByTestId('hero-choose')).toHaveAttribute('href', '/mk/designs/prom')
  await expect(page.getByTestId('hero-example')).toHaveAttribute('href', '/mk/invitations/prom-red-carpet')
})

test('a header menu opens, closes with Escape and gives the keyboard back', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/mk')
  const button = page.locator('[aria-controls=menu-invitations]')
  await button.click()
  await expect(page.locator('#menu-invitations a')).toHaveCount(6)
  await page.keyboard.press('Tab')
  await page.keyboard.press('Escape')
  await expect(page.locator('#menu-invitations')).toHaveCount(0)
  await expect(button).toBeFocused()
})

test('the language button changes the language and keeps the page', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/mk/packages?category=prom')
  await page.locator('.lang-button').click()
  await page.getByRole('button', { name: 'Shqip' }).click()
  await expect(page).toHaveURL(/\/sq\/packages\?category=prom/)
})

for (const width of [320, 390]) {
  test(`nothing slides sideways at ${width}px, the menu open or closed`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    for (const lang of ['mk', 'sq']) {
      await page.goto(`/${lang}`)
      await expect(page.getByTestId('demo-seal')).toBeVisible()
      await page.getByTestId('demo-seal').click()
      const extra = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(await extra(), lang).toBeLessThanOrEqual(0)
      await page.locator('.burger').click()
      await expect(page.locator('#mnav')).toBeVisible()
      expect(await extra(), `${lang} menu`).toBeLessThanOrEqual(0)
    }
  })
}
