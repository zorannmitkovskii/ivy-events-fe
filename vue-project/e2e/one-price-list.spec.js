import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** 790 / 1.490 / 3.490 in the panel of a birthday: what is locked, what an upgrade costs, one gallery only. */
const USER_ID = '11111111-1111-1111-1111-111111111111'
const EVENT_ID = '22222222-2222-2222-2222-222222222222'
const GB = 1024 ** 3
const pkg = (id, packageType, mk, price, gallery = null) => ({ id, name: mk, packageType, packageCategory: 'BIRTHDAY', price, currentPrice: price, currency: 'MKD', nameI18n: { mk }, features: [], gallery })
const TOP = { storageBytes: 5 * GB, uploadDays: 30, accessMonths: 24 }
const BIRTHDAY = [pkg('b1', 'INV_BASIC', 'Покана', 790), pkg('b2', 'INV_PRO', 'Прослава', 1490), pkg('b3', 'INV_PREMIUM', 'Спомени', 3490, TOP)]
const GALLERY = [pkg('g1', 'GALLERY_BASIC', 'Basic', 2000, { ...TOP, storageBytes: 3 * GB, accessMonths: 12 }), pkg('g2', 'GALLERY_PREMIUM', 'Premium', 3000, TOP)]

async function panel(page, has, path) {
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route(/\/(v1\/api|public)\//, async (route) => {
    const p = new URL(route.request().url()).pathname
    let body = { data: [] }
    if (p.endsWith('/category/BIRTHDAY')) body = BIRTHDAY
    else if (p.endsWith('/category/GALLERY')) body = GALLERY
    else if (p.endsWith('/add-ons')) body = { data: { packages: [], hasGallery: false, hasPlanning: true, onSale: [], owned: [], upgradeCredits: {}, notSold: [], ...has } }
    else if (/\/events?\/(full\/)?[0-9a-f-]{36}(\/full)?$/.test(p)) body = { data: { id: EVENT_ID, categoryType: 'BIRTHDAY', eventCategory: 'BIRTHDAY', date: has.date } }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
  })
  await signIn(page, { userId: USER_ID, eventId: EVENT_ID, roles: ['USER'], packages: has.packages })
  await page.goto(`/mk/dashboard/events/${path}`)
}

test('the invitation goes up for 700 or 2.700', async ({ page }) => {
  await panel(page, { packages: ['INV_BASIC'], hasPlanning: false, upgradeCredits: { INV_PRO: 790, INV_PREMIUM: 790 } }, 'packages')
  await expect(page.locator('.package-card .price-amount')).toHaveText(['700 MKD', '2700 MKD'])
})

test('one gallery: the third package takes the gallery out of the cart', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await panel(page, { packages: [] }, 'packages')
  await expect(page.locator('.package-card')).toHaveCount(3)
  await page.getByRole('button', { name: 'Галерија', exact: true }).click()
  await page.locator('.package-card').filter({ hasText: 'Premium' }).locator('.add-cart-btn').click()
  await expect(page.locator('.cart-total-amount')).toHaveText('3000 MKD')
  await page.getByRole('button', { name: 'Покана (Планер)' }).click()
  await page.locator('.package-card').nth(2).locator('.add-cart-btn').click()
  await expect(page.locator('.cart-total-amount')).toHaveText('3490 MKD')
  await expect(page.locator('.cart-item')).toHaveCount(1)
  await expect(page.locator('.cart-item')).not.toContainText('Premium')
})

test('with the invitation alone the tables say which package opens them', async ({ page }) => {
  await panel(page, { packages: ['INV_BASIC'], hasPlanning: false }, 'tables')
  await expect(page.getByTestId('planning-notice')).toBeVisible()
})

test('the cart says until when the gallery works, and when its access is too short', async ({ page }) => {
  const day = new Date()
  day.setUTCDate(day.getUTCDate() + 350)
  await panel(page, { packages: [], date: day.toISOString().slice(0, 10) }, 'packages')
  await expect(page.locator('.package-card')).toHaveCount(3)
  await page.getByRole('button', { name: 'Галерија', exact: true }).click()
  await page.locator('.package-card').filter({ hasText: 'Basic' }).locator('.add-cart-btn').click()
  day.setUTCDate(day.getUTCDate() + 30)
  await expect(page.getByTestId('cart-gallery')).toContainText(day.toISOString().slice(0, 10).split('-').reverse().join('.'))
  await expect(page.getByTestId('cart-gallery').getByRole('status')).toBeVisible()
  await page.locator('.package-card').filter({ hasText: 'Premium' }).locator('.add-cart-btn').click()
  await expect(page.getByTestId('cart-gallery')).toBeVisible()
  await expect(page.getByTestId('cart-gallery').getByRole('status')).toHaveCount(0)
})
