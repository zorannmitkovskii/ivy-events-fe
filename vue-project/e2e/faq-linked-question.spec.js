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

const settled = (page) => expect(page.getByText('Прашање 3')).toBeVisible()
/** Under the sticky header and in the upper half of the screen. */
async function onTheQuestion(page) {
  await expect(page.locator('#save-the-date-answer')).toBeVisible()
  await expect.poll(() => page.evaluate(() => {
    const top = document.getElementById('save-the-date').getBoundingClientRect().top
    return top >= document.querySelector('header').getBoundingClientRect().bottom - 1 && top < innerHeight / 2
  }), { timeout: 5000 }).toBe(true)
}

for (const [name, viewport] of [['phone', { width: 390, height: 844 }], ['computer', { width: 1366, height: 768 }]]) {
  test(`${name}: five times opened from the address, each time on the question`, async ({ browser }) => {
    test.setTimeout(90000)
    for (let time = 0; time < 5; time++) {
      const context = await browser.newContext({ viewport })
      const page = await context.newPage()
      await slowSite(page)
      await page.goto('/mk/faq#save-the-date')
      await settled(page)
      await page.waitForTimeout(700)
      await onTheQuestion(page)
      await context.close()
    }
  })

  test(`${name}: from a link, back, forward and in another language`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await slowSite(page)
    await page.goto('/mk/save-the-date')
    await page.evaluate(() => {
      const link = document.querySelector('a[href="/mk/faq#save-the-date"]')
      link?.scrollIntoView()
    })
    const link = page.locator('a[href="/mk/faq#save-the-date"]')
    if (await link.count()) await link.first().click()
    else await page.goto('/mk/faq#save-the-date')
    await settled(page)
    await onTheQuestion(page)
    await page.goBack()
    await expect(page).toHaveURL(/save-the-date$/)
    await page.goForward()
    await expect(page).toHaveURL(/faq#save-the-date$/)
    await page.waitForTimeout(700)
    await onTheQuestion(page)
    await page.goto('/sq/faq#save-the-date')
    await page.waitForTimeout(2200)
    await onTheQuestion(page)
  })
}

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
