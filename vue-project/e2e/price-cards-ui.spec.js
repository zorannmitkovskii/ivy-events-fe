import { test, expect } from '@playwright/test'
import { openPrices } from './support/packages.js'

/** The price cards and the comparison on every width people come with (UI-01, UI-02, UI-03, UX-02). */
const noSideways = async (page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
const cutText = (page, selector) => page.locator(selector).evaluateAll((all) => all.filter((el) => el.offsetParent && el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent.trim()))

test('the buttons of a row are level, in each language and occasion, light and dark', async ({ page }) => {
  for (const lang of ['mk', 'en', 'sq']) {
    for (const [i, category] of ['wedding', 'birthday', 'corporate', 'gallery'].entries()) {
      await page.emulateMedia({ colorScheme: i % 2 ? 'dark' : 'light' })
      await openPrices(page, lang, category, 1366)
      const tops = await page.locator('[data-testid=plan] .btn').evaluateAll((all) => all.map((el) => el.getBoundingClientRect().top))
      expect(Math.max(...tops) - Math.min(...tops), `${lang} ${category}`).toBeLessThanOrEqual(2)
      const lines = await page.getByTestId('plan').evaluateAll((all) => all.map((card) => card.querySelectorAll('li').length))
      expect(Math.max(...lines)).toBeLessThanOrEqual({ wedding: 6, gallery: 4 }[category] ?? 5)
      const names = await page.getByTestId('see-all').evaluateAll((all) => all.map((el) => el.getAttribute('aria-label')))
      expect(new Set(names).size).toBe(names.length)
    }
  }
})

test('nothing is cut at 200% zoom', async ({ page }) => {
  for (const lang of ['mk', 'sq']) {
    // 1366px at 200% is a 683px window.
    await openPrices(page, lang, 'wedding', 683, '&view=all')
    await noSideways(page)
    expect(await cutText(page, '[data-testid=plan] *, .compare th, .compare td')).toEqual([])
  }
})

for (const width of [320, 360, 390, 430]) {
  test(`two packages side by side with their names in sight at ${width}px`, async ({ page }, info) => {
    for (const [lang, category] of [['mk', 'wedding'], ['en', 'birthday'], ['sq', 'corporate'], ['mk', 'gallery']]) {
      await openPrices(page, lang, category, width, '&view=all#compare')
      const heads = page.locator('.compare thead th')
      await expect(heads).toHaveCount(3)
      await noSideways(page)
      expect(await cutText(page, '.compare th, .compare td, .pairs button')).toEqual([])
      if (category === 'gallery') {
        await expect(page.getByTestId('compare-pair-0')).toHaveCount(0)
        await expect(page.locator('.compare tbody tr')).toHaveCount(7)
        await page.getByTestId('compare-all').click()
        await expect(page.locator('.compare tbody tr')).toHaveCount(2)
        continue
      }
      const first = await heads.allTextContents()
      await page.getByTestId('compare-pair-1').click()
      await expect(page.getByTestId('compare-pair-1')).toHaveAttribute('aria-pressed', 'true')
      const second = await heads.allTextContents()
      expect(second[1]).toBe(first[2])

      // Far down the table the names are still there, right under the menu.
      const row = page.locator('.compare tbody:first-of-type tr:visible').last()
      await row.evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().top - 200))
      const [menu, head] = await page.evaluate(() => [document.querySelector('header').getBoundingClientRect().bottom, document.querySelector('.compare thead th').getBoundingClientRect().top])
      expect(Math.abs(head - menu)).toBeLessThanOrEqual(2)
      if (category === 'wedding') await info.attach(`compare-${width}`, { body: await page.screenshot({ path: `test-results/compare-${width}.png` }), contentType: 'image/png' })
    }
  })
}

test('on a phone the price, whom it is for and the button come together', async ({ page }) => {
  await openPrices(page, 'mk', 'wedding', 390)
  const heights = await page.getByTestId('plan').evaluateAll((all) => all.map((card) => card.querySelector('.btn').getBoundingClientRect().bottom - card.getBoundingClientRect().top))
  for (const height of heights) expect(height).toBeLessThan(420)
})

test('the prices, the comparison and the calculator work without a mouse', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openPrices(page, 'mk', 'wedding', 1366)
  await page.locator('[data-category=CORPORATE]').focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('[data-category=CORPORATE]')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('[data-category=CORPORATE]')).toBeFocused()

  // Shift+Tab back up the page: what has the focus is never under the menu.
  await page.getByTestId('compare-all').focus()
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Shift+Tab')
    const { top, menu, inMenu, outline } = await page.evaluate(() => {
      const el = document.activeElement
      return { top: el.getBoundingClientRect().top, menu: document.querySelector('header').getBoundingClientRect().bottom, inMenu: !!el.closest('header'), outline: getComputedStyle(el).outlineStyle }
    })
    if (!inMenu) expect(top).toBeGreaterThanOrEqual(menu - 1)
    expect(outline).not.toBe('none')
  }

  const small = await page.locator('main .btn:visible, main .pkg-tabs button:visible, main summary:visible, main .see-all:visible').evaluateAll((all) => all.map((el) => [el.textContent.trim().slice(0, 30), Math.round(el.getBoundingClientRect().height)]).filter(([, height]) => height < 44))
  expect(small).toEqual([])
})

test('the calculator says what is wrong at its field and reads out a new result', async ({ page }) => {
  await openPrices(page, 'mk', 'gallery', 390)
  await page.goto('/mk/qr-galerija#examples')
  await expect(page.locator('#examples')).toBeInViewport()
  await expect(page.locator('#examples li')).toHaveText([/3\.000 MB.*6\.999/, /3\.500 MB.*7\.999/])
  const video = page.getByTestId('size-video')
  for (const [typed, says] of [['72.004', 'decimals'], ['2120.004', 'decimals'], ['-1', 'negative']]) {
    await video.fill(typed)
    await expect(video).toHaveAttribute('aria-invalid', 'true')
    await expect(video).toHaveAttribute('aria-describedby', 'size-video-error')
    await expect(page.locator('#size-video-error'), says).toBeVisible()
    await expect(page.getByTestId('size-answer')).toHaveCount(0)
  }
  const result = page.locator('[role=status]').filter({ has: page.getByTestId('size-answer') })
  await video.fill('72')
  await expect(result).toContainText('Basic')
  await video.fill('2120')
  await expect(result).toContainText('Premium')
  await video.fill('2120.01')
  await expect(result).toContainText('0,01 MB')
  await expect(page.getByTestId('size-choose')).toHaveCount(0)
  await expect(page.getByTestId('size-write')).toHaveAttribute('href', '/mk/contact')

  // The gallery recommended goes along to signing up, with its price; nothing is bought on the way (R30-14).
  const posts = []
  page.on('request', (request) => { if (request.method() !== 'GET' && !/analytics|track/.test(request.url())) posts.push(request.url()) })
  await video.fill('2120')
  await expect(page.getByTestId('size-choose')).toHaveText(/Premium · 3\.000/)
  await page.getByTestId('size-choose').click()
  await expect(page).toHaveURL(/\/mk\/auth\/signup/)
  await expect(page.getByTestId('chosen-plan')).toContainText(/Premium.*3\.000/)
  expect(posts).toEqual([])
})

test('the home example follows the occasion, and nothing is sent', async ({ page }) => {
  await openPrices(page, 'mk', 'wedding', 390)
  await page.goto('/mk')
  const posts = []
  page.on('request', (request) => { if (request.method() !== 'GET') posts.push(request.url()) })
  await page.locator('[data-track=home-occasion-birthday]').click()
  await expect(page.getByTestId('demo-occasion')).toHaveText('Пример за роденден')
  await expect(page.getByTestId('hero-price')).toContainText('790')
  await expect(page.getByTestId('hero-choose')).toHaveAttribute('href', '/mk/designs/birthday')
  await page.getByTestId('demo-seal').click()
  await page.getByTestId('demo-withGuest').click()
  await expect(page.getByTestId('demo-count')).toContainText('14')
  await page.getByTestId('demo-no').click()
  await expect(page.getByTestId('demo-count')).toContainText('12')
  await page.getByTestId('demo-restart').click()
  await expect(page.getByTestId('demo-seal')).toBeVisible()
  expect(posts).toEqual([])
})

test('the questions and the example open and answer from the keyboard, in reach of a thumb', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openPrices(page, 'mk', 'wedding', 390)
  const small = () => page.locator('main button:visible, main summary:visible, main .btn:visible').evaluateAll((all) => all
    .map((el) => [el.textContent.trim().slice(0, 30), Math.round(el.getBoundingClientRect().height)]).filter(([, height]) => height < 44))

  await page.goto('/mk/faq')
  const question = page.locator('main [aria-expanded]').first()
  await question.focus()
  const before = await question.getAttribute('aria-expanded')
  await page.keyboard.press('Enter')
  await expect(question).not.toHaveAttribute('aria-expanded', before)
  expect.soft(await small(), 'faq').toEqual([])

  await page.goto('/mk')
  await page.getByTestId('demo-seal').focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('.names')).toBeFocused()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Space')
  await expect(page.getByTestId('demo-yes')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('demo-count')).toContainText('13')
  expect.soft(await small(), 'home').toEqual([])
  const moving = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect.getTiming().duration > 50).length)
  expect.soft(moving).toBe(0)
})
