import { test, expect } from '@playwright/test'

/** A vendor's public addresses: the old one, the withdrawn one, and what a search engine reads (VD-70). */
const PROFILE = { id: 'v-1', slug: 'nova-adresa', name: 'Ателје А', type: 'FLOWERS', city: 'Скопје', values: {}, fields: [], services: [], tags: [], relatedPosts: [] }

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
  await page.route('**/v1/api/**', (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname.replace('/v1/api', '')
    const ok = (data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data }) })
    if (path.endsWith('/seo')) {
      const at = (lang) => `https://ivyevents.mk/${lang}/vendors/flowers/nova-adresa`
      return ok({ title: 'Ателје А · Цвеќе, Скопје', description: 'Ателје А — Цвеќе', canonicalUrl: at(url.searchParams.get('lang')), noindex: false, locale: url.searchParams.get('lang'),
        alternates: ['mk', 'en', 'sq'].map((locale) => ({ locale, url: at(locale) })) })
    }
    // The server answers an old address with the vendor's present one.
    if (path === '/public/vendors/stara-adresa' || path === '/public/vendors/nova-adresa') return ok(PROFILE)
    if (path === '/public/vendors/povlechen') return route.fulfill({ status: 410, contentType: 'application/json', body: JSON.stringify({ success: false, errorCode: 'VENDOR_UNAVAILABLE' }) })
    if (path === '/public/microsite') return ok({ profile: PROFILE, slug: 'nova-adresa', theme: 'CLASSIC', media: [], albums: [], sections: {}, details: {}, services: [], content: { hero: { title: 'Цвеќе' }, services: [], gallery: [], chapters: [], eventTypes: [] } })
    return ok([])
  })
})

test('an address from before goes on to the one they have now, in every language', async ({ page }) => {
  await page.goto('/mk/vendors/photography/stara-adresa?event=e-1')
  await expect(page).toHaveURL(/\/mk\/vendors\/flowers\/nova-adresa\?event=e-1$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ателје А')
  await expect(page).toHaveTitle('Ателје А · Цвеќе, Скопје')
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://ivyevents.mk/mk/vendors/flowers/nova-adresa')
  await expect(page.locator('link[rel="alternate"][hreflang="sq"]')).toHaveCount(1)
  await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0)
  await page.goto('/mk/s/stara-adresa')
  await expect(page).toHaveURL(/\/mk\/s\/nova-adresa$/)
})

test('a withdrawn profile says so, and is not to be indexed', async ({ page }) => {
  await page.goto('/en/vendors/flowers/povlechen')
  await expect(page.getByTestId('vendor-unavailable')).toBeVisible()
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
})
