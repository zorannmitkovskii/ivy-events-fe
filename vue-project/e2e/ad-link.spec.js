/* global process */
import { test, expect } from '@playwright/test'
import { pushInApp } from './support/app.js'
import { stubPackages } from './support/packages.js'

/** An ad opened inside an app, followed to a sign-up and out to the phone's browser (ST-04). Chromium with the app's name, not the app itself. */
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-S911B; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36'
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83'
const APPS = {
  'Instagram on Android': { app: 'Instagram', android: true, agent: `${ANDROID} Instagram 361.0.0.46.88 Android` },
  'Facebook on Android': { app: 'Facebook', android: true, agent: `${ANDROID} [FB_IAB/FB4A;FBAV/491.0.0.0;]` },
  'Instagram on iPhone': { app: 'Instagram', android: false, agent: `${IPHONE} Instagram 361.0.0.35.82` },
}
const TAGS = 'utm_source=instagram&utm_medium=ad&utm_campaign=zima27'
const WORDS = { mk: 'Отвори во прелистувач', sq: 'Hape në shfletues' }

for (const [name, { app, android, agent }] of Object.entries(APPS)) {
  test.describe(name, () => {
    test.use({ userAgent: agent, viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true, permissions: ['clipboard-read', 'clipboard-write'] })

    for (const lang of ['mk', 'sq']) {
      test(`the offer, its language and the campaign go along to the browser (${lang})`, async ({ page }) => {
        await stubPackages(page)
        await page.goto(`/${lang}/packages?category=prom&${TAGS}`)
        await expect(page.getByTestId('plan')).toHaveCount(3)
        await page.goto(`/${lang}/auth/signup?product=prom&plan=pro&${TAGS}`)

        const notice = page.getByTestId('in-app-notice')
        await expect(notice).toContainText(app)
        await expect(page.locator('button.social')).toHaveCount(0)
        const open = page.getByTestId('in-app-open')
        await expect(open).toHaveText(WORDS[lang])
        let address
        if (android) {
          const href = await open.getAttribute('href')
          expect(href).toMatch(/^intent:\/\/.*#Intent;scheme=http;action=android\.intent\.action\.VIEW;/)
          address = new URL(href.replace(/^intent:/, 'http:').replace(/#Intent.*/, ''))
        } else {
          await open.click()
          await expect(page.getByTestId('in-app-copied')).toContainText('Safari')
          address = new URL(await page.evaluate(() => navigator.clipboard.readText()))
        }
        expect(address.pathname).toBe(`/${lang}/auth/signup`)
        expect(Object.fromEntries(address.searchParams)).toEqual({ product: 'prom', plan: 'pro', utm_source: 'instagram', utm_medium: 'ad', utm_campaign: 'zima27' })
        // Here it goes on too: the e-mail form is below.
        await expect(page.locator('input[type="email"]').first()).toBeVisible()
        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
        if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/in-app-${android ? 'android' : 'iphone'}-${app}-${lang}.png` })
      })
    }
  })
}

test('the campaign that left the address is put back, and an e-mail never goes along', async ({ browser }) => {
  const context = await browser.newContext({ userAgent: APPS['Instagram on Android'].agent })
  const page = await context.newPage()
  await stubPackages(page)
  await page.goto(`/mk/auth/signup?${TAGS}`)
  await pushInApp(page, '/mk/auth/login?email=ana@example.com&redirect=/mk/packages?category=prom')
  await expect(page.getByTestId('in-app-open')).toHaveAttribute('href', /\/mk\/auth\/login/)
  const href = await page.getByTestId('in-app-open').getAttribute('href')
  expect(href).toContain('utm_campaign=zima27')
  expect(new URL(href.replace(/^intent:/, 'http:')).searchParams.get('redirect')).toBe('/mk/packages?category=prom')
  expect(href).not.toMatch(/ana|example\.com/)
  await context.close()
})

test('an interrupted sign-up is there when they come back', async ({ browser }) => {
  const context = await browser.newContext({ userAgent: APPS['Instagram on Android'].agent })
  const page = await context.newPage()
  await stubPackages(page)
  await page.goto(`/mk/auth/signup?product=prom&plan=pro&${TAGS}`)
  const name = page.locator('input[autocomplete="given-name"]')
  await name.fill('Ана')
  await page.goto('/mk/faq')
  await page.goBack()
  await expect(name).toHaveValue('Ана')
  await expect(page).toHaveURL(/product=prom&plan=pro/)
  await context.close()
})

test('an ordinary browser keeps Google', async ({ page }) => {
  await page.goto('/mk/auth/login')
  await expect(page.locator('button.social')).toBeVisible()
  await expect(page.getByTestId('in-app-notice')).toHaveCount(0)
})
