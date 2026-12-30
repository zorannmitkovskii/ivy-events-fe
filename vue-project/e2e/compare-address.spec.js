import { test, expect } from '@playwright/test'
import { PACKAGES, openPrices } from './support/packages.js'

/** The comparison is in the address: a reload, a new tab and Back show the same one (BUG-013). */
const COMPARE = /category=wedding.*view=all.*#compare$/

async function underTheMenu(page) {
  const place = () => page.evaluate(() => ({
    title: document.querySelector('#compare h2').getBoundingClientRect().top, menu: document.querySelector('header').getBoundingClientRect().bottom,
  }))
  await expect.poll(async () => { const { title, menu } = await place(); return title >= menu - 1 && title < menu + 160 }).toBe(true)
}

const allRows = (page) => expect(page.locator('.compare tbody tr:not(.section-row)')).toHaveCount(PACKAGES.WEDDING[0].features.length)

for (const width of [1366, 390]) {
  test(`every feature stays after a reload, in a new tab, Back and Forward at ${width}px`, async ({ page, context }) => {
    await openPrices(page, 'mk', 'wedding', width)
    await page.getByTestId('plan').nth(1).getByTestId('see-all').click()
    await expect(page).toHaveURL(COMPARE)
    await allRows(page)
    await underTheMenu(page)

    await page.reload()
    await allRows(page)
    await underTheMenu(page)

    const other = await context.newPage()
    await openPrices(other, 'mk', 'wedding', width, '&view=all#compare')
    await allRows(other)
    await underTheMenu(other)
    await other.close()

    await page.goBack()
    await expect(page).not.toHaveURL(/view=all/)
    await page.goForward()
    await allRows(page)
    await underTheMenu(page)

    await page.goto('/mk/faq')
    await page.goBack()
    await allRows(page)
    await underTheMenu(page)
  })
}

test('only the differences takes the mode out of the address and leaves the page where it is', async ({ page }) => {
  await openPrices(page, 'mk', 'wedding', 1366, '&view=all#compare')
  await underTheMenu(page)
  await page.mouse.wheel(0, 40)
  const before = await page.evaluate(() => window.scrollY)
  await page.getByTestId('compare-all').click()
  await expect(page).toHaveURL(/category=wedding#compare$/)
  await expect(page.locator('.shared')).toBeVisible()
  expect(Math.abs(await page.evaluate(() => window.scrollY) - before)).toBeLessThan(120)
})

test('an older link with #compare leads to the comparison', async ({ page }) => {
  await openPrices(page, 'mk', 'corporate', 1366, '#compare')
  await underTheMenu(page)
  await expect(page.locator('#compare')).toContainText('Комплет')
})

test('the payment questions speak of the occasion looked at, on all six tabs and in three languages', async ({ page }) => {
  const FOREIGN = { corporate: /Прослава|Спомени|Celebration|Memories|Festa“|Kujtime/, birthday: /„Настан“|Комплет|“Event”|“Complete”|„Ngjarje“|„Komplet“/ }
  for (const lang of ['mk', 'en', 'sq']) {
    await openPrices(page, lang, 'wedding', 1366)
    for (const category of ['WEDDING', 'BIRTHDAY', 'PROM', 'GRADUATION', 'CORPORATE', 'GALLERY']) {
      await page.locator(`[data-category=${category}]`).click()
      await expect(page.locator(`[data-category=${category}]`)).toHaveAttribute('aria-pressed', 'true')
      const questions = page.locator('[data-testid=payment-questions]')
      await questions.locator('details').evaluateAll((all) => all.forEach((each) => { each.open = true }))
      if (category !== 'GALLERY') await expect(questions).toContainText(lang === 'en' ? '2,000' : '2.000')
      await expect(questions).not.toContainText(category === 'CORPORATE' ? FOREIGN.corporate : FOREIGN.birthday)
      await expect(questions).not.toContainText(/[{}]/)
    }
  }
})
