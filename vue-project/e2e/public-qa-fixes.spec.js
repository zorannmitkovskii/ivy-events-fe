import { test, expect } from '@playwright/test'
import { pushInApp } from './support/app.js'

/**
 * The public site's defects from the QA pass of 2026-12-18, as a visitor
 * meets them: wrong addresses, dead links, the privacy policy that did not
 * exist, and a page wider than a phone.
 */

test('an address nobody defined shows the 404 page, not the home page', async ({ page }) => {
  await page.goto('/mk/ova-ne-postoi')

  await expect(page.getByTestId('not-found')).toBeVisible()
  await expect(page).toHaveURL(/\/mk\/ova-ne-postoi$/)
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
})

test('an invitation address that names no design is a 404, a real design is not', async ({ page }) => {
  await page.goto('/mk/invitations/nepostoi-xyz')
  await expect(page.getByTestId('not-found')).toBeVisible()
  await expect(page).toHaveURL(/\/mk\/invitations\/nepostoi-xyz$/)

  await page.goto('/mk/invitations/elegant-chateau')
  await expect(page.getByTestId('not-found')).toHaveCount(0)
})

test('moving from a real design to an invented one inside the app is still a 404', async ({ page }) => {
  await page.goto('/mk/invitations/elegant-chateau')
  await expect(page.getByTestId('not-found')).toHaveCount(0)

  // Same route, only :design changes: a beforeEnter guard would not run here.
  await pushInApp(page, '/mk/invitations/nepostoi-xyz')
  await expect(page.getByTestId('not-found')).toBeVisible()
  await expect(page).toHaveURL(/\/mk\/invitations\/nepostoi-xyz$/)
})

test('the 404 keeps an encoded address as it was typed', async ({ page }) => {
  await page.goto('/mk/invitations/ne%20postoi')
  await expect(page.getByTestId('not-found')).toBeVisible()
  await expect(page).toHaveURL(/\/mk\/invitations\/ne%20postoi$/)
})

test('an address without a language gets the default one', async ({ page }) => {
  await page.goto('/contact')
  await expect(page).toHaveURL(/\/mk\/contact$/)
})

test('sign-up links go to real, localized pages', async ({ page }) => {
  await page.goto('/en/auth/signup')

  await expect(page.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute('href', '/en/privacy')
  await expect(page.getByRole('link', { name: 'Help' })).toHaveAttribute('href', '/en/faq')
  await expect(page.getByRole('link', { name: 'Contact' })).toHaveAttribute('href', '/en/contact')
})

test('sign-up says when the email is not valid', async ({ page }) => {
  await page.goto('/mk/auth/signup')
  const email = page.locator('input[type="email"]')

  await email.fill('whitestarmag@')
  await email.blur()
  await expect(page.getByTestId('signup-email-error')).toBeVisible()
  // The error is tied to the field, so a screen reader reads it with it.
  await expect(email).toHaveAttribute('aria-invalid', 'true')
  await expect(email).toHaveAttribute('aria-describedby', 'signup-email-error')

  await email.fill('qa@domain..com')
  await email.blur()
  await expect(page.getByTestId('signup-email-error')).toBeVisible()

  await email.fill('qa@example.com')
  await email.blur()
  await expect(page.getByTestId('signup-email-error')).toHaveCount(0)
  await expect(email).not.toHaveAttribute('aria-invalid', 'true')
})

test('sign-up is in Albanian on the Albanian site', async ({ page }) => {
  await page.goto('/sq/auth/signup')
  await expect(page.getByRole('button', { name: 'Krijo llogarinë' })).toBeVisible()
})

test('the privacy policy exists in every language and the footer links it', async ({ page }) => {
  for (const [lang, title] of [['mk', 'Политика за приватност'], ['en', 'Privacy Policy'], ['sq', 'Politika e privatësisë']]) {
    await page.goto(`/${lang}/privacy`)
    await expect(page.locator('h1')).toHaveText(title)
    await expect(page.getByTestId('privacy-policy')).toBeVisible()
  }

  await page.goto('/mk')
  const footer = page.locator('footer')
  await expect(footer.locator('a[href="/mk/privacy"]').first()).toBeVisible()
  await expect(footer.locator('a[href="/mk/feedback"]')).toHaveCount(0)
})

test('the home page opens a real design for every occasion, never a demo that is not there', async ({ page }) => {
  await page.goto('/mk')
  await expect(page.getByTestId('hero-example')).toHaveAttribute('href', '/mk/invitations/elegant-chateau')
  const hrefs = await page.locator('#examples a[href*="/invitations/"]')
    .evaluateAll((links) => links.map((a) => a.getAttribute('href')))
  expect(hrefs).toHaveLength(5)
  expect(hrefs.filter((h) => h.includes('/invitations/demo-'))).toEqual([])
})

for (const path of ['/mk/privacy', '/mk/terms']) {
  test(`${path} sits in the site's container like the other pages`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(path)

    // Breadcrumb and hero, as on FAQ and About.
    await expect(page.locator('.page-hero .wrap h1')).toBeVisible()
    const text = await page.locator('.wrap .prose').boundingBox()
    // A reading column with a margin, not a line from one edge to the other.
    expect(text.x).toBeGreaterThan(40)
    expect(text.width).toBeLessThan(900)
  })
}

for (const path of ['/mk', '/mk/packages', '/mk/privacy', '/mk/terms']) {
  test(`${path} does not scroll sideways on a phone`, async ({ page }) => {
    // Two plan tabs with their real labels are what made the row too wide.
    await page.route('**/packages**', (route) => route.fulfill({ json: { success: true, data: [] } }))
    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto(path)
    await page.waitForLoadState('networkidle')

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow).toBeLessThanOrEqual(0)
  })
}

test('the packages page says its headline once', async ({ page }) => {
  await page.goto('/mk/packages')
  await expect(page.locator('h1')).toHaveCount(1)
  // Line breaks differ between the two, so compare the words, not the text.
  const words = (s) => s.replace(/\s+/g, ' ').trim()
  const headline = words(await page.locator('h1').innerText())
  const subheads = (await page.locator('h2').allInnerTexts()).map(words)
  expect(subheads).not.toContain(headline)
})

test('the examples and the guest demo on the home page have an address each', async ({ page }) => {
  for (const [id, heading] of [['examples', 'examples-title'], ['demo', 'guest-demo-title']]) {
    await page.goto(`/mk#${id}`)
    await page.reload()
    await expect(page.locator(`[id="${id}"]`)).toHaveCount(1)
    await expect(page.locator(`#${id} #${heading}`)).toBeInViewport()
  }
})

test('the button on the gallery page leads to the example a guest can try, on a phone too', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/mk/qr-galerija')
  await page.getByTestId('gallery-demo-open').click()
  await expect(page).toHaveURL(/#try$/)
  await expect(page.getByTestId('gallery-demo-photo').first()).toBeInViewport()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0)
})

test('an answer opened in the FAQ is open again after a reload', async ({ page }) => {
  await page.goto('/mk/faq?utm_source=viber')
  await page.locator('#photos .faq-question').click()
  await expect(page).toHaveURL(/\/mk\/faq\?utm_source=viber#photos$/)
  await page.reload()
  await expect(page.locator('#photos .faq-question')).toHaveAttribute('aria-expanded', 'true')
  await expect(page.locator('#photos .faq-question')).toBeInViewport()
})
