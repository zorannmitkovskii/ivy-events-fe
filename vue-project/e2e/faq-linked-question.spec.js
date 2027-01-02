import { test, expect } from '@playwright/test'

/**
 * /mk/faq#save-the-date opens on that question and stays on it (QA-FAQ), also
 * when the prices and the admin's questions, which stand above it, come late.
 */
const json = (data) => ({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data }) })
const pkg = (packageType, price, packageCategory) => ({ id: packageType + price, packageType, packageCategory, name: packageType, price, currentPrice: price, currency: 'MKD', features: [] })
const WEDDING = [pkg('INV_BASIC', 2999, 'WEDDING'), pkg('INV_PRO', 4999, 'WEDDING'), pkg('INV_PREMIUM', 6999, 'WEDDING')]
const PARTY = [pkg('INV_BASIC', 990, 'PROM'), pkg('INV_PRO', 1990, 'PROM')]
const GALLERY = [pkg('GALLERY_BASIC', 2000, 'GALLERY'), pkg('GALLERY_PREMIUM', 3000, 'GALLERY')]

async function slowSite(page) {
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  let late = 300
  await page.route(/\/v1\/api\/|\/public\/(packages|faq)/, async (route) => {
    const url = route.request().url()
    late += 120
    await new Promise((done) => setTimeout(done, Math.min(late, 1500)))
    if (url.includes('/packages/category/')) {
      const category = url.split('/').pop()
      return route.fulfill(json(category === 'WEDDING' ? WEDDING : category === 'GALLERY' ? GALLERY : PARTY)).catch(() => {})
    }
    if (url.includes('/faq')) {
      // This list answers bare.
      const items = [1, 2, 3].map((id) => ({ id, question: `Прашање ${id}`, answer: 'Одговор. '.repeat(20), groupKey: 'invitations' }))
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(items) }).catch(() => {})
    }
    return route.fulfill(json([])).catch(() => {})
  })
}

const settled = (page) => expect(page.getByText('Прашање 3')).toBeVisible({ timeout: 20000 })
/** Clear of the sticky header by 16 px, 1 px allowed either way; only this question is opened by the address. */
async function onTheQuestion(page, id = 'save-the-date') {
  await expect(page.locator(`#${id}-answer`)).toBeVisible()
  const gap = () => page.evaluate((at) => Math.round(
    document.getElementById(at).getBoundingClientRect().top - document.querySelector('header').getBoundingClientRect().bottom), id)
  await expect.poll(gap, { timeout: 5000 }).toBeGreaterThanOrEqual(15)
  const atEnd = await page.evaluate(() => window.scrollY + innerHeight >= document.documentElement.scrollHeight - 2)
  if (!atEnd) expect(await gap()).toBeLessThanOrEqual(17)
  await expect(page.locator(`#${id} .faq-question`)).toBeFocused()
  expect(await page.locator('.faq-question[aria-expanded="true"]').count()).toBe(1)
}

const SIZES = [[360, 740], [390, 844], [1366, 768], [1440, 844]]
for (const [width, height] of SIZES) {
  for (const id of ['save-the-date', 'gallery-access']) {
    test(`${width}px: five times opened on #${id}, and after a refresh`, async ({ browser }) => {
      test.setTimeout(90000)
      // Each in a browser with nothing kept.
      await Promise.all(Array.from({ length: 5 }, async (_, time) => {
        const context = await browser.newContext({ viewport: { width, height } })
        const page = await context.newPage()
        await slowSite(page)
        await page.goto(`/mk/faq#${id}`)
        await settled(page)
        await page.waitForTimeout(700)
        await onTheQuestion(page, id)
        if (time === 0) {
          await page.reload()
          await settled(page)
          await page.waitForTimeout(700)
          await onTheQuestion(page, id)
        }
        await context.close()
      }))
    })
  }
}

for (const lang of ['mk', 'en', 'sq']) {
  test(`${lang}: from a link, and Back returns to where the reader was`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 844 })
    await slowSite(page)
    await page.goto(`/${lang}/qr-galerija`)
    const link = page.getByTestId('who-sees').getByRole('link')
    await link.scrollIntoViewIfNeeded()
    await page.waitForTimeout(1800)
    const before = await page.evaluate(() => window.scrollY)
    await link.click()
    await settled(page)
    await page.waitForTimeout(700)
    await onTheQuestion(page, 'gallery-access')
    // Read on, leave, and come back: the place it was left at, not the question again.
    await page.mouse.move(600, 500)
    await page.mouse.wheel(0, -500)
    await page.waitForTimeout(400)
    const left = await page.evaluate(() => window.scrollY)
    await page.goBack()
    await expect(page).toHaveURL(/qr-galerija$/)
    await expect.poll(async () => Math.abs(await page.evaluate(() => window.scrollY) - before)).toBeLessThan(120)
    await page.goForward()
    await settled(page)
    await expect.poll(async () => Math.abs(await page.evaluate(() => window.scrollY) - left)).toBeLessThan(5)
  })
}

test('an address with a question that is not ours starts at the top', async ({ page }) => {
  await slowSite(page)
  await page.goto('/mk/faq#nema-takvo')
  await settled(page)
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
})

test('a reader who scrolls is not pulled back', async ({ page }) => {
  await slowSite(page)
  await page.goto('/mk/faq#save-the-date')
  await expect(page.locator('#save-the-date-answer')).toBeVisible()
  await page.waitForTimeout(600)
  await page.mouse.move(600, 400)
  await page.mouse.wheel(0, -4000)
  await settled(page)
  await page.waitForTimeout(500)
  expect(await page.evaluate(() => window.scrollY)).toBeLessThan(300)
})
