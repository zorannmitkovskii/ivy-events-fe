/* global process */
import { test, expect } from '@playwright/test'
import { openPrices } from './support/packages.js'

/** A phone's price cards: the name, the price, one sentence, the button and three differences (UI-PRICE-01). */
const LANGS = ['mk', 'en', 'sq']
const OCCASIONS = ['wedding', 'birthday', 'prom', 'graduation', 'corporate', 'gallery']
const seen = (page) => page.getByTestId('plan').evaluateAll((all) => all.map((card) => [...card.querySelectorAll('li')].filter((line) => line.offsetParent).map((line) => line.textContent.trim())))
const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const cut = (page) => page.locator('[data-testid=plan] *').evaluateAll((all) => all.filter((el) => el.offsetParent && el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent.trim()))

test('the wedding cards say what each package adds, and the page is shorter', async ({ page }) => {
  await openPrices(page, 'mk', 'wedding', 390)
  const [basic, pro, premium] = await seen(page)
  expect(basic.join()).toMatch(/Дигитална покана.*RSVP.*Неограничен број гости/)
  expect(pro.join()).toMatch(/маси/)
  expect(pro.join()).toMatch(/Увоз/)
  expect(pro.join()).toMatch(/QR евиденција/)
  expect(premium.join()).toMatch(/5 GB · 24 месеци/)
  expect(premium.join()).toMatch(/Буџет/)
  expect(premium.join()).toMatch(/Задачи/)
  await expect(page.getByTestId('plan').nth(1)).toContainText('Сè од „Basic“')
  await page.waitForTimeout(600)
  const plans = Math.round((await page.locator('.plans').boundingBox()).height)
  const whole = await page.evaluate(() => document.documentElement.scrollHeight)
  console.log(`cards ${plans}px, page ${whole}px`)
  expect(plans).toBeLessThan(1650) // 1.941 before, the same prices
  if (process.env.SHOTS) await page.locator('.plans').screenshot({ path: `${process.env.SHOTS}/after-wedding.png` })
})

for (const lang of LANGS) {
  test(`${lang}: every occasion on every width, and at 200% zoom`, async ({ page }) => {
    test.setTimeout(120000)
    for (const occasion of OCCASIONS) {
      await openPrices(page, lang, occasion, 390)
      // 320 px is a 640 px window at 200%.
      for (const width of [320, 360, 390, 430, 1440]) {
        await page.setViewportSize({ width, height: 844 })
        const lines = (await seen(page)).map((card) => card.length)
        for (const count of lines) width < 768 ? expect(count, `${occasion} ${width}`).toBe(3) : expect(count, `${occasion} ${width}`).toBeGreaterThan(3)
        expect(await sideways(page), `${occasion} ${width}`).toBeLessThanOrEqual(0)
        expect(await cut(page), `${occasion} ${width}`).toEqual([])
      }
    }
  })
}

test('the whole list is reached with the keyboard, and the offers are written once', async ({ page }) => {
  await openPrices(page, 'mk', 'wedding', 390)
  await page.getByTestId('see-all').first().focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/view=all.*#compare/)
  await expect(page.locator('.compare tbody tr').first()).toBeVisible()
  const offers = await page.evaluate(() => [...document.querySelectorAll('script[type="application/ld+json"]')].map((each) => JSON.parse(each.textContent))
    .flatMap((data) => data['@graph'] || data).flatMap((each) => each.offers?.offers || each.offers || []).map((offer) => offer.url || offer.name))
  expect(new Set(offers).size).toBe(offers.length)
  await page.goBack()
  await page.getByTestId('plan').nth(1).locator('.btn').click()
  await expect(page).toHaveURL(/signup\?product=wedding&plan=pro/)
  await expect(page.getByTestId('chosen-plan')).toContainText('4.999')
})
