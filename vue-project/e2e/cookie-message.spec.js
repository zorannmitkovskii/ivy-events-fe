/* global process */
import { test, expect } from '@playwright/test'
import { stubPackages } from './support/packages.js'

/** The message on a first visit: short, both answers alike and in reach, nothing with the focus behind it (UI-05). */
async function open(page, width, path) {
  await page.setViewportSize({ width, height: 844 })
  await stubPackages(page)
  await page.addInitScript(() => { if (!sessionStorage.getItem('asked')) { localStorage.removeItem('cookie_consent'); sessionStorage.setItem('asked', '1') } })
  await page.goto(path)
  await expect(page.locator('.cookie-consent')).toBeVisible()
}
const buttons = (page) => page.locator('.cookie-consent button')

for (const width of [320, 390]) {
  for (const lang of ['mk', 'en', 'sq']) {
    test(`${lang} ${width}px: both answers are whole, alike and clear of the edges, also with large letters`, async ({ page }) => {
      await open(page, width, `/${lang}/packages`)
      for (const size of ['16px', '32px']) {
        await page.evaluate((letters) => document.querySelector('.cookie-consent').style.setProperty('font-size', letters), size)
        for (const button of await buttons(page).all()) {
          await button.scrollIntoViewIfNeeded()
          await button.click({ trial: true })
          const box = await button.boundingBox()
          expect(box.height).toBeGreaterThanOrEqual(44)
          expect(box.x).toBeGreaterThanOrEqual(0)
          expect(box.x + box.width).toBeLessThanOrEqual(width)
        }
      }
      await page.mouse.move(0, 0)
      const looks = await buttons(page).evaluateAll((all) => all.map((el) => { const s = getComputedStyle(el); return [s.backgroundColor, s.color, s.borderColor, s.fontWeight].join() }))
      expect(looks[0]).toBe(looks[1])
      await page.evaluate(() => document.querySelector('.cookie-consent').removeAttribute('style'))
      const { height } = await page.locator('.cookie-consent').boundingBox()
      expect(height, lang).toBeLessThanOrEqual(width === 390 ? 150 : 170)
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/cookie-${lang}-${width}.png` })
    })
  }
}

for (const path of ['/mk', '/mk/packages', '/mk/qr-galerija']) {
  test(`what has the focus is never behind the message on ${path}`, async ({ page }) => {
    await open(page, 390, path)
    await page.locator('#main a, #main button').first().focus()
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press('Tab')
      await page.waitForTimeout(30)
      const behind = await page.evaluate(() => {
        const el = document.activeElement
        if (!el.closest('#main') || el.closest('.sticky-cta')) return ''
        const { top } = document.querySelector('.cookie-consent').getBoundingClientRect()
        const box = el.getBoundingClientRect()
        return box.height < top && box.bottom > top + 1 ? `${el.textContent.trim().slice(0, 40)} ${Math.round(box.bottom - top)}` : ''
      })
      if (behind) {
        // A smooth way there can still be going on.
        await page.waitForTimeout(700)
        expect(await page.evaluate(() => document.activeElement.getBoundingClientRect().bottom <= document.querySelector('.cookie-consent').getBoundingClientRect().top + 1), `${path}: ${behind}`).toBe(true)
      }
    }
  })
}

for (const [answer, said, kept] of [[0, 'no', 'rejected'], [1, 'yes', 'accepted']]) {
  test(`"${said}" is remembered and does what it did before`, async ({ page }) => {
    const counted = []
    page.on('request', (request) => { if (/site-events|googletagmanager/.test(request.url())) counted.push(request.url()) })
    await open(page, 390, '/mk')
    expect(counted).toEqual([])
    await buttons(page).nth(answer).focus()
    await page.keyboard.press('Enter')
    await expect(page.locator('.cookie-consent')).toHaveCount(0)
    expect(await page.evaluate(() => localStorage.getItem('cookie_consent'))).toBe(kept)
    await page.goto('/mk/packages')
    await expect(page.getByTestId('plan').first()).toBeVisible()
    await expect(page.locator('.cookie-consent')).toHaveCount(0)
    if (said === 'no') expect(counted).toEqual([])
  })
}

test('the details lead to what the policy says about it', async ({ page }) => {
  await open(page, 390, '/mk')
  await page.locator('.cookie-consent a').click()
  await expect(page).toHaveURL(/\/mk\/privacy#cookies$/)
  await expect(page.locator('#cookies')).toBeInViewport()
  await expect(page.locator('.cookie-consent')).toBeVisible()
})
