/* global process */
import { test, expect } from '@playwright/test'
import { stubPackages } from './support/packages.js'

/** WEB-03 and WEB-04: one exact answer by the title, an example that can be checked, and where each leads. */
const SAID = {
  mk: { gallery: 'Самостојната QR галерија чини 2.000', without: 'без покана', seating: 'Пробајте со 6 гости. За свадба, Pro од 4.999', one: '1 фотографија' },
  en: { gallery: 'The QR gallery on its own costs', without: 'without an invitation', seating: 'Try it with 6 guests. For a wedding, Pro from', one: '1 photo' },
  sq: { gallery: 'Galeria QR më vete kushton 2.000', without: 'pa ftesë', seating: 'Provojeni me 6 të ftuar. Për dasmë, Pro nga 4.999', one: '1 foto' },
}
const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

for (const [lang, said] of Object.entries(SAID)) {
  test(`${lang}: the two pages answer first, and the examples hold`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await stubPackages(page)
    await page.goto(`/${lang}/qr-galerija`)
    const answer = page.getByTestId('gallery-answer')
    for (const part of [said.gallery, said.without, '3 GB', '5 GB']) await expect(answer).toContainText(part)
    await expect(answer).toBeInViewport()
    await expect(page.getByTestId('gallery-two-ways')).toContainText('Premium')
    // The example's own claim: one upload, one photo on the host's side.
    await expect(page.getByTestId('gallery-example')).toContainText(said.one)
    await page.getByTestId('gallery-demo-photo').first().click()
    await page.getByTestId('gallery-demo-preview').click()
    await page.getByTestId('gallery-demo-send').click()
    await expect(page.getByTestId('gallery-demo-count')).toHaveText(said.one)
    await page.getByTestId('gallery-two-ways').scrollIntoViewIfNeeded()
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/qr-${lang}.png` })
    expect(await wide(page)).toBeLessThanOrEqual(0)
    await page.locator('[data-track=qr-gallery-pick]').click()
    await expect(page).toHaveURL(new RegExp(`/${lang}/packages\\?category=gallery#plans`))

    await page.goto(`/${lang}/raspored-po-masi`)
    await expect(page.getByTestId('guide-answer')).toContainText(said.seating)
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/maps-${lang}.png` })
    expect(await wide(page)).toBeLessThanOrEqual(0)
    await page.getByTestId('guide-try').click()
    await expect(page).toHaveURL(/demo=seating#demo-organiser/)
    await expect(page.locator('#demo-organiser')).toBeInViewport()
  })
}

test('on a phone the first offer is whole on the screen once the occasion is picked', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await stubPackages(page)
  await page.goto('/mk/packages')
  for (const occasion of ['BIRTHDAY', 'GALLERY', 'WEDDING']) {
    await page.locator(`[data-category=${occasion}]`).click()
    const card = page.getByTestId('plan').first()
    await expect(card.locator('a.btn')).toBeVisible()
    await page.locator('#plans').evaluate((tabs) => tabs.scrollIntoView())
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/ceni-${occasion}.png` })
    // The name, the sum and the button, with what is different right under them.
    await expect(card.locator('h3'), occasion).toBeInViewport({ ratio: 1 })
    await expect(card.locator('.price'), occasion).toBeInViewport({ ratio: 1 })
    await expect(card.locator('a.btn'), occasion).toBeInViewport({ ratio: 1 })
    await expect(card.locator('ul'), occasion).toBeInViewport({ ratio: 1 })
  }
})
