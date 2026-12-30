import { test, expect } from '@playwright/test'
import { openPrices, stubPackages } from './support/packages.js'

/** The fixed bar, the tabs and the comparison lead on from what is being looked at (IVY-R30-01 to 04). */
const bar = (page) => page.getByTestId('sticky-action')
const inside = (page, selector) => page.locator(selector).evaluate((el) => {
  const { left, right } = el.getBoundingClientRect()
  return left >= -1 && right <= window.innerWidth + 1
})

for (const width of [360, 390, 430]) {
  test(`the gallery page leads to the galleries, and the whole code can be seen at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 780 })
    await stubPackages(page)
    await page.goto('/mk/qr-galerija')
    await expect(bar(page)).toHaveText('Избери галерија')
    const code = page.getByTestId('sample-qr')
    await code.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
    const [qr, sticky] = [await code.boundingBox(), await bar(page).boundingBox()]
    expect(qr.y).toBeGreaterThan(64)
    expect(qr.y + qr.height).toBeLessThan(sticky.y)
    await bar(page).click()
    await expect(page).toHaveURL(/\/mk\/packages\?category=gallery#plans$/)
    await expect(page.getByTestId('plan')).toHaveCount(2)
  })
}

test('on the gallery prices the bar waits for the cards to pass, then leads to the comparison', async ({ page }) => {
  await openPrices(page, 'mk', 'gallery', 390, '#plans')
  await expect(page.getByTestId('plan').first()).toBeInViewport()
  await expect(bar(page)).toHaveCount(0)
  await page.locator('.final').scrollIntoViewIfNeeded()
  await expect(bar(page)).toHaveText('Спореди ги двете галерии')
  await bar(page).click()
  await expect(page.locator('#compare')).toBeInViewport()
  await expect(page).toHaveURL(/category=gallery#compare$/)
})

for (const width of [360, 390]) {
  test(`the chosen tab is in sight at ${width}px, also after a reload and Back`, async ({ page }) => {
    for (const slug of ['wedding', 'birthday', 'corporate', 'graduation', 'prom', 'gallery']) {
      await openPrices(page, 'mk', slug, width, '#plans')
      const tab = `[data-category=${slug.toUpperCase()}]`
      await expect(page.locator(tab)).toHaveAttribute('aria-pressed', 'true')
      await expect.poll(() => inside(page, tab)).toBe(true)
    }
    await page.reload()
    await expect.poll(() => inside(page, '[data-category=GALLERY]')).toBe(true)
    await page.goBack()
    await expect(page.locator('[data-category=PROM]')).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(() => inside(page, '[data-category=PROM]')).toBe(true)
  })
}

test('the comparison opens on the card’s own package, also after a reload', async ({ page }) => {
  const heads = page.locator('.compare thead th:not(:first-child)')
  for (const [slug, card, names] of [
    ['wedding', 0, ['Basic', 'Pro']], ['wedding', 1, ['Basic', 'Pro']], ['wedding', 2, ['Pro', 'Premium']], ['prom', 2, ['Прослава', 'Спомени']],
  ]) {
    await openPrices(page, 'mk', slug, 390)
    await page.getByTestId('see-all').nth(card).click()
    await expect(heads).toHaveText(names)
    await page.reload()
    await expect(heads).toHaveText(names)
  }
  // Another occasion does not keep the pair, and a pair nobody has is ignored.
  await page.locator('[data-category=WEDDING]').click()
  await expect(page).not.toHaveURL(/pair=/)
  await openPrices(page, 'mk', 'wedding', 390, '&view=all&pair=gold-silver#compare')
  await expect(heads).toHaveText(['Basic', 'Pro'])
  await openPrices(page, 'mk', 'gallery', 390, '&view=all&pair=pro-premium#compare')
  await expect(heads).toHaveText(['Basic', 'Premium'])
  await openPrices(page, 'mk', 'wedding', 1366, '&view=all&pair=pro-premium#compare')
  await expect(heads).toHaveCount(3)
})

test('with the occasion picked, making an invitation leads to its designs and never asks for it', async ({ page }) => {
  await openPrices(page, 'mk', 'prom', 390)
  await bar(page).click()
  await expect(page).toHaveURL(/\/mk\/designs\/prom#designs$/)
  await page.setViewportSize({ width: 1366, height: 844 })
  await page.goto('/mk/designs/wedding?package=basic')
  await expect(page.getByTestId('hero-create')).toHaveAttribute('href', /\/mk\/designs\/wedding\?package=basic#designs$/)
  await expect(page.locator('header .btn-primary').first()).toHaveAttribute('href', /package=basic#designs$/)
  // Without an occasion the question stays.
  await page.goto('/mk/designs')
  await expect(page.getByTestId('hero-create')).toHaveAttribute('href', '/mk/event-category')
})

test('Back from a design finds the filter and the place in the list', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await stubPackages(page)
  const designs = ['coastal-breeze', 'modern-collage', 'parisian-wedding', 'persian-wedding']
  await page.route(/invitation-templates/, (route) => route.fulfill({
    json: designs.map((id) => ({ id, name: id, path: `invitations/${id}`, eventCategory: 'WEDDING', active: true })),
  }))
  await page.goto('/mk/designs/wedding?package=basic')
  const last = page.locator('.design').last()
  await last.scrollIntoViewIfNeeded()
  await expect(bar(page)).toHaveCount(0)
  const before = await page.evaluate(() => window.scrollY)
  expect(before).toBeGreaterThan(100)
  await last.locator('a.btn-light').click()
  await expect(page).toHaveURL(/\/mk\/invitations\//)
  await page.goBack()
  await expect(page).toHaveURL(/\/mk\/designs\/wedding\?package=basic$/)
  await expect.poll(async () => Math.abs(await page.evaluate(() => window.scrollY) - before)).toBeLessThan(60)
})

test('the occasion is changed on purpose, and an invitation begun is asked about first', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 844 })
  await stubPackages(page)
  await page.goto('/mk/invitations/coastal-breeze?edit=true&new=1&fix=brideName')
  await page.locator('[data-info-field="brideName"]:visible').fill('Елена')
  await page.waitForTimeout(1200)
  await page.getByTestId('change-occasion').click()
  await expect(page).toHaveURL(/\/mk\/event-category/)
  await expect(page.getByTestId('start-choice')).toBeVisible()
  const kept = await page.evaluate(() => localStorage.getItem('invitation_draft_v1'))
  expect(kept).toContain('Елена')
})
