/* global process */
import { test, expect } from '@playwright/test'
import { stubPackages } from './support/packages.js'

/** After "Прикачи" the count and the way on are on the screen together, whole (UI-QR-01). */
async function open(page, width, asked) {
  await page.setViewportSize({ width, height: 844 })
  await stubPackages(page)
  if (asked) await page.addInitScript(() => localStorage.removeItem('cookie_consent'))
  await page.goto('/mk/qr-galerija#try')
  await expect(page.getByTestId('gallery-demo-photo')).toHaveCount(3)
  await expect(page.locator('.cookie-consent')).toHaveCount(asked ? 1 : 0)
}
async function send(page) {
  await page.getByTestId('gallery-demo-photo').first().click()
  await page.getByTestId('gallery-demo-preview').click()
  await page.getByTestId('gallery-demo-send').click()
}
/** Nothing lies over the element: not at its middle, not at its top or bottom edge. */
const free = (locator) => locator.evaluate((el) => {
  const { left, top, width, height } = el.getBoundingClientRect()
  return [2, height / 2, height - 2].every((y) => {
    const hit = document.elementFromPoint(left + width / 2, top + y)
    return !!hit && (hit === el || el.contains(hit))
  })
})

for (const width of [360, 390, 430]) {
  for (const asked of [false, true]) {
    test(`${width}px ${asked ? 'with' : 'without'} the cookie message: the count and the whole button are seen`, async ({ page }) => {
      await open(page, width, asked)
      await send(page)
      const count = page.getByTestId('gallery-demo-count')
      const pick = page.getByTestId('gallery-demo-pick')
      await expect(count).toHaveText('1 фотографија')
      await expect(page.getByTestId('gallery-demo-said')).toHaveAttribute('aria-live', 'polite')
      await expect(page.getByTestId('gallery-demo-said')).toContainText('Ништо не е зачувано')
      for (const part of [count, pick, page.getByTestId('gallery-demo-again')]) await expect.poll(() => free(part)).toBe(true)
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/demo-${width}-${asked}.png` })
      await pick.click()
      await expect(page).toHaveURL(/\/mk\/packages\?category=gallery#plans$/)
      await expect(page.getByTestId('plan')).toHaveCount(2)
      await page.goBack()
      await expect(count).toHaveText('1 фотографија')
      await expect(count).toBeInViewport()
    })
  }
}

test('again starts over, a double click adds nothing, and no photo is sent', async ({ page }) => {
  const sent = []
  page.on('request', (request) => { if (request.method() !== 'GET') sent.push(request.url()) })
  await open(page, 390, false)
  await page.getByTestId('gallery-demo-photo').first().click()
  await page.getByTestId('gallery-demo-preview').dblclick()
  await expect(page.getByTestId('gallery-demo-send')).toBeVisible()
  await page.getByTestId('gallery-demo-send').dblclick()
  await expect(page.getByTestId('gallery-demo-count')).toHaveText('1 фотографија')
  await expect(page).toHaveURL(/qr-galerija/)
  await page.getByTestId('gallery-demo-again').click()
  await expect(page.getByTestId('gallery-demo-photo')).toHaveCount(3)
  await expect(page.locator('[aria-pressed="true"][data-testid="gallery-demo-photo"]')).toHaveCount(0)
  await expect(page.getByTestId('gallery-demo-host').locator('img')).toHaveCount(0)
  expect(sent).toEqual([])
})
