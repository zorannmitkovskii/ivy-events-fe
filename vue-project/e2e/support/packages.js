import { readFileSync } from 'node:fs'
import { expect } from '@playwright/test'

/** The 17 offers as the public price list gives them (offers.json, read from it on 30.12.2026). */
const OFFERS = JSON.parse(readFileSync(new URL('./offers.json', import.meta.url), 'utf8'))
const i18n = ([mk, en, sq]) => ({ mk, en, sq })

export const PACKAGES = Object.fromEntries(Object.entries(OFFERS).map(([packageCategory, offers]) => [packageCategory, offers.map((offer) => ({
  id: `${packageCategory}-${offer.type}`, packageCategory, packageType: offer.type, name: offer.name[0], nameI18n: i18n(offer.name),
  price: offer.price, currentPrice: offer.price, currency: 'MKD', gallery: offer.gallery,
  features: offer.features.map(([mk, en, sq, included], i) => ({ id: `${packageCategory}-${offer.type}-${i}`, name: mk, nameI18n: { mk, en, sq }, included })),
}))]))

/** Every occasion is open and sold for these prices; nothing else of the server answers with content. */
export async function stubPackages(page, packages = PACKAGES) {
  await page.addInitScript(() => { if (!localStorage.getItem('cookie_consent')) localStorage.setItem('cookie_consent', 'rejected') })
  await page.route(/\/(v1\/api|public)\//, (route) => {
    const path = new URL(route.request().url()).pathname
    const category = path.match(/\/public\/packages\/category\/(\w+)$/)?.[1]
    if (category) return route.fulfill({ json: packages[category] || [] })
    if (path.endsWith('/event-categories')) return route.fulfill({ json: { data: Object.keys(packages).map((each) => ({ category: each, available: true })) } })
    return route.fulfill({ json: { success: true, data: [] } })
  })
}

/** @param rest what follows the occasion in the address (`&view=all#compare`) */
export async function openPrices(page, lang, category, width, rest = '') {
  await page.setViewportSize({ width, height: 844 })
  await stubPackages(page)
  await page.goto(`/${lang}/packages?category=${category}${rest}`)
  await expect(page.getByTestId('plan')).toHaveCount(category === 'gallery' ? 2 : 3)
}
