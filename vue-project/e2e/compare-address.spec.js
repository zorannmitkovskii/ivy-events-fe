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

/** The long tables wait closed: the cards say what most people came for (R30-11). */
test('the comparison and the whole price list open with the keyboard, and every price is in the page before that', async ({ page }) => {
  await openPrices(page, 'mk', 'wedding', 390)
  for (const [fold, inside] of [['compare-fold', '.compare'], ['overview-fold', '[data-testid=price-overview] table']]) {
    await expect(page.locator(inside)).toBeHidden()
    await page.getByTestId(fold).locator('summary').first().focus()
    await page.keyboard.press('Enter')
    await expect(page.locator(inside)).toBeVisible()
    await page.keyboard.press('Space')
    await expect(page.locator(inside)).toBeHidden()
  }
  const all = await page.locator('[data-testid=price-overview] table').evaluate((table) => table.textContent)
  for (const pkg of Object.values(PACKAGES).flat()) expect(all).toContain(pkg.price.toLocaleString('de-DE'))
  // Closed by hand, a link to it opens it again, though the address already names it.
  await page.getByTestId('plan').first().getByTestId('see-all').click()
  await expect(page.locator('.compare')).toBeVisible()
  await page.getByTestId('compare-fold').locator('summary').first().click()
  await expect(page.locator('.compare')).toBeHidden()
  await page.getByTestId('plan').first().getByTestId('see-all').click()
  await expect(page.locator('.compare')).toBeVisible()
})

for (const answer of ['cookie-decline', 'cookie-accept']) {
  test(`phone: the fixed bar waits for the ${answer} answer, and the package stays chosen`, async ({ page }) => {
    await page.addInitScript(() => { if (!sessionStorage.getItem('asked')) { sessionStorage.setItem('asked', '1'); localStorage.removeItem('cookie_consent') } })
    await page.addInitScript(() => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'cookie_consent' && !window.__answered) return; set.call(this, k, v) } })
    await openPrices(page, 'mk', 'birthday', 390)
    const button = page.locator(`[data-track="${answer}"]`)
    await expect(button).toBeInViewport({ ratio: 1 })
    await expect(page.locator('.sticky-cta')).toBeHidden()
    await page.evaluate(() => { window.__answered = true })
    await button.click()
    await expect(page.locator('.cookie-consent')).toHaveCount(0)
    await expect(page.locator('.sticky-cta')).toBeVisible()
    await expect(page).toHaveURL(/category=birthday$/)
    await expect(page.locator('[data-category=BIRTHDAY]')).toHaveAttribute('aria-pressed', 'true')
  })
}
