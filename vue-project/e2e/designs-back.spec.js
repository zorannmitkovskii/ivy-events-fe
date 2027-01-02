import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'

/** From the designs to an example and back: the occasion, the package, the card and the focus are there (UI-06). */
const OCCASIONS = { bday: 'BIRTHDAY', kids: 'BIRTHDAY', corp: 'CORPORATE', prom: 'PROM', grad: 'GRADUATION' }
const styles = readFileSync(new URL('../src/config/designStyles.js', import.meta.url), 'utf8')
const templates = [...styles.matchAll(/^ {2}'([a-z0-9-]+)': '/gm)].map(([, id]) => ({
  id, name: id, path: `invitations/${id}`, eventCategory: OCCASIONS[id.split('-')[0]] || 'WEDDING',
}))

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 })
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route(/\/(public|v1\/api)\//, (route) => {
    const path = new URL(route.request().url()).pathname
    if (path.includes('invitation-templates')) return route.fulfill({ json: templates })
    if (path.includes('/packages/')) return route.fulfill({ json: [{ id: 'p1', packageType: 'INV_BASIC', packageCategory: 'WEDDING', name: 'Basic', price: 2999, currency: 'MKD' }] })
    return route.fulfill({ json: { success: true, data: [] } })
  })
})

/** The chosen tab is whole on the screen. */
async function tabIsWhole(page) {
  const box = await page.locator('.list [aria-current="page"]').boundingBox()
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(360)
}

for (const keyboard of [false, true]) {
  for (const [occasion, filter] of [['wedding', 'basic'], ['prom', null]]) {
    test(`${occasion}${filter ? ` and ${filter}` : ''}, an example and Back ${keyboard ? 'with the keyboard' : 'by touch'}`, async ({ page }) => {
      await page.goto(`/mk/designs/${occasion}`)
      await expect(page.locator('.design').first()).toBeVisible()
      if (filter) await page.locator(`[data-package="${filter}"]`).click()
      const link = page.locator('.design [data-opens]').nth(1)
      const id = await link.getAttribute('data-opens')
      await link.scrollIntoViewIfNeeded()
      await page.waitForTimeout(500)
      const [address, before] = [page.url(), await page.evaluate(() => window.scrollY)]
      if (keyboard) { await link.focus(); await page.keyboard.press('Enter') } else await link.click()
      await expect(page).toHaveURL(new RegExp(`/invitations/${id}`))
      await page.waitForTimeout(500)
      await page.goBack()
      await expect(page).toHaveURL(address)
      await expect(page.locator(`[data-opens="${id}"]`)).toBeFocused()
      await expect(page.locator(`[data-opens="${id}"]`)).toBeInViewport()
      await expect.poll(async () => Math.abs(await page.evaluate(() => window.scrollY) - before)).toBeLessThan(10)
      if (filter) await expect(page.locator(`[data-package="${filter}"]`)).toHaveAttribute('aria-pressed', 'true')
      await tabIsWhole(page)
    })
  }
}

test('nothing found can be cleared, and the home page starts a new choice', async ({ page }) => {
  await page.goto('/mk/designs/wedding?package=basic&saved=1')
  const empty = page.getByTestId('no-designs')
  await empty.getByRole('button', { name: 'Исчисти филтри' }).click()
  await expect(page).toHaveURL(/\/designs\/wedding$/)
  await expect(page.locator('.design').first()).toBeVisible()
  await page.goto('/mk')
  await page.locator('[data-track=home-occasion-birthday]').click()
  await page.getByTestId('hero-choose').click()
  await expect(page).toHaveURL(/\/designs\/birthday$/)
  await expect(page.locator('.list [aria-current="page"]')).toHaveText('Родендени и забави')
  for (const kind of ['package', 'style']) await expect(page.locator(`[data-${kind}][aria-pressed="true"]:not([data-${kind}=""])`)).toHaveCount(0)
  await tabIsWhole(page)
})
