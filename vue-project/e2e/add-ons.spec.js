import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** Extra services: the administrator puts one on sale, a customer pays for it, the team delivers it. */
const USER_ID = '11111111-1111-1111-1111-111111111111'
const EVENT_ID = '22222222-2222-2222-2222-222222222222'

const SPACE = { id: 's1', nameI18n: { mk: 'Галерија +2 GB' }, descriptionI18n: { mk: 'Уште 2 GB за слики.' }, price: 400, currency: 'MKD', kind: 'STORAGE', storageGb: 2, feature: null, packages: ['INV_PRO', 'GALLERY_BASIC'], repeatable: true, active: true }
const PRINT = { ...SPACE, id: 's2', nameI18n: { mk: 'Печатени покани' }, descriptionI18n: {}, price: 1500, kind: 'MANUAL', storageGb: null, repeatable: false }
const PRO = { id: 'p1', name: 'Pro', packageType: 'INV_PRO', price: 4999, currentPrice: 4999, currency: 'MKD', nameI18n: {}, features: [] }

async function stub(page, answers) {
  const calls = []
  await page.route(/\/(v1\/api|api\/cpay|public\/(packages|discounts))\//, async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace(/^.*\/v1\/api/, '')
    const body = request.postData() ? request.postDataJSON() : null
    calls.push({ method: request.method(), path, body })
    const key = Object.keys(answers).find((k) => {
      const [method, end] = k.split(' ')
      return request.method() === method && path.endsWith(end)
    })
    const answer = key ? answers[key] : null
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(typeof answer === 'function' ? answer(body) : answer) })
  })
  return calls
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
})

test('a package bought for another event hides nothing here; one this event has does', async ({ page }) => {
  const PREMIUM = { ...PRO, id: 'p2', name: 'Premium', packageType: 'INV_PREMIUM', price: 8999, currentPrice: 8999 }
  let held = []
  await stub(page, {
    'GET /packages/category/WEDDING': [PRO, PREMIUM],
    [`GET /events/${EVENT_ID}/add-ons`]: () => ({ data: { packages: held, onSale: [], owned: [], upgradeCredits: {} } }),
  })
  // The token says Premium, bought for some other event.
  await signIn(page, { userId: USER_ID, eventId: EVENT_ID, roles: ['USER'], packages: ['INV_PREMIUM'] })
  await page.goto('/mk/dashboard/events/packages')
  await expect(page.locator('.package-card')).toHaveCount(2)

  held = ['INV_PRO']
  await page.reload()
  await expect(page.locator('.package-card')).toHaveCount(1)
  await expect(page.locator('.package-card')).toContainText('Premium')
})

test('an upgrade shows and charges only the difference, and the coupon lowers it', async ({ page }) => {
  const calls = await stub(page, {
    'GET /packages/category/WEDDING': [PRO],
    [`GET /events/${EVENT_ID}/add-ons`]: { data: { packages: ['INV_BASIC'], onSale: [], owned: [], upgradeCredits: { INV_PRO: 2999, INV_PREMIUM: 2999 } } },
    'POST /discounts/validate': { valid: true, discountPercent: 50, promotionName: 'Половина' },
    'POST /init': { paymentUrl: 'about:blank', fields: { Details2: 'ref1' } },
  })
  await signIn(page, { userId: USER_ID, eventId: EVENT_ID, roles: ['USER'] })
  await page.goto('/mk/dashboard/events/packages')

  const card = page.locator('.package-card')
  await expect(card.locator('.price-old')).toHaveText('4999 MKD')
  await expect(card.locator('.price-amount')).toHaveText('2000 MKD')
  await expect(card.getByTestId('upgrade-note')).toContainText('2999 MKD')
  await card.locator('.add-cart-btn').click()
  await expect(page.locator('.cart-total-amount')).toHaveText('2000 MKD')
  await page.screenshot({ path: 'test-results/upgrade-difference.png', fullPage: true })

  await page.locator('.discount-input').fill('HALF')
  await page.locator('.discount-btn').click()
  await expect(page.locator('.cart-total-amount')).toHaveText('1000 MKD')
  await page.locator('.cart-checkout-btn').click()
  await expect.poll(() => calls.find((c) => c.path.endsWith('/init'))?.body).toMatchObject({ amount: 1000, packageTypes: ['INV_PRO'] })
})

test('a customer adds services to the cart, with or without a package', async ({ page }) => {
  const calls = await stub(page, {
    'GET /packages/category/WEDDING': [PRO],
    [`GET /events/${EVENT_ID}/add-ons`]: { data: {
      packages: ['GALLERY_BASIC'],
      hasGallery: true,
      onSale: [SPACE, { ...PRINT, packages: ['INV_PRO'] }],
      owned: [{ id: 'o1', addOnId: 'x', nameI18n: { mk: 'Посебен дизајн' }, status: 'TO_DO' }],
    } },
    'POST /discounts/validate': { valid: true, discountPercent: 50, promotionName: 'Половина' },
    'POST /init': { paymentUrl: 'about:blank', fields: { Details2: 'ref1' } },
  })
  await signIn(page, { userId: USER_ID, eventId: EVENT_ID, roles: ['USER'] })
  await page.goto('/mk/dashboard/events/packages')

  await expect(page.getByTestId('add-ons-owned')).toContainText('Посебен дизајн')
  await expect(page.getByTestId('add-ons-owned')).toContainText('Се подготвува')
  await expect(page.getByTestId('add-on-s2')).toHaveCount(0)

  // The package in the cart opens the service that goes with it.
  await page.locator('.add-cart-btn').first().click()
  await page.getByTestId('add-on-s1').getByRole('button').click()
  await page.getByTestId('add-on-s2').getByRole('button').click()
  await expect(page.locator('.cart-total-amount')).toHaveText('6899 MKD')

  // The coupon halves the package only.
  await page.locator('.discount-input').fill('HALF')
  await page.locator('.discount-btn').click()
  await expect(page.locator('.cart-total-amount')).toHaveText('4400 MKD')
  await page.screenshot({ path: 'test-results/add-ons-customer.png', fullPage: true })

  // Without the package its service goes too.
  await page.locator('.cart-item', { hasText: 'Pro' }).locator('.cart-item-remove').click()
  await expect(page.locator('.cart-item')).toHaveCount(1)
  await page.locator('.cart-checkout-btn').click()
  await expect.poll(() => calls.find((c) => c.path.endsWith('/init'))?.body)
    .toMatchObject({ amount: 400, packageTypes: [], addOnIds: ['s1'] })
})

test('the administrator puts a service on sale and finishes a paid one', async ({ page }) => {
  let orders = [{ id: 'o1', name: 'Печатени покани', eventName: 'Ана и Марко', eventDate: '2027-06-12', customerEmail: 'ana@example.com', price: 1500, currency: 'MKD', paidAt: '2026-12-20T10:00:00', done: false }]
  const calls = await stub(page, {
    'GET /packages': [PRO],
    'GET /admin/add-ons': { data: [{ ...SPACE, active: false, price: null }] },
    'PUT /admin/add-ons/s1': (body) => ({ data: { ...SPACE, ...body } }),
    'GET /admin/add-ons/orders': () => ({ data: { content: orders, totalElements: orders.length } }),
    'POST /orders/o1/done': () => { orders = []; return null },
    'GET /me/privileges': [],
  })
  await signIn(page, { userId: USER_ID, eventId: 'none', roles: ['ADMIN', 'USER'] })
  await page.goto('/mk/admin/packages')

  await page.getByTestId('tab-addOns').click()
  await expect(page.locator('tbody tr')).toContainText(['Нема цена'])
  await page.screenshot({ path: 'test-results/add-ons-admin-list.png', fullPage: true })
  await page.getByTestId('add-on-edit-s1').click()
  await page.getByTestId('add-on-active').check()
  await page.getByTestId('add-on-save').click()
  await expect(page.getByTestId('add-on-error')).toContainText('Внесете цена')
  await page.getByTestId('add-on-price').fill('400')
  await page.screenshot({ path: 'test-results/add-ons-admin-form.png' })
  await page.getByTestId('add-on-save').click()
  await expect.poll(() => calls.find((c) => c.method === 'PUT')?.body).toMatchObject({ price: 400, active: true, storageGb: 2 })

  await page.getByTestId('tab-orders').click()
  await expect(page.locator('tbody tr')).toContainText(['Ана и Марко'])
  await page.screenshot({ path: 'test-results/add-ons-admin-orders.png', fullPage: true })
  await page.getByTestId('order-done-o1').click()
  await page.locator('#order-note').fill('Испратени по пошта')
  await page.getByTestId('order-confirm').click()
  await expect(page.getByText('Нема услуги што чекаат')).toBeVisible()
  expect(calls.find((c) => c.path.endsWith('/done')).body).toEqual({ done: true, note: 'Испратени по пошта' })
})

test('a wedding buys its gallery on top: the packages say so and lead to it, on the site and in the panel', async ({ page }) => {
  const GALLERY = { ...PRO, id: 'g1', name: 'BASIC', packageType: 'GALLERY_BASIC', price: 2000, currentPrice: 2000 }
  await stub(page, {
    'GET /packages/category/WEDDING': [PRO],
    'GET /packages/category/GALLERY': [GALLERY],
    [`GET /events/${EVENT_ID}/add-ons`]: { data: { packages: [], hasGallery: false, onSale: [SPACE], owned: [], upgradeCredits: {} } },
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/mk/packages')
  const extra = page.getByTestId('gallery-extra')
  await expect(extra).toContainText('2.000')
  await extra.scrollIntoViewIfNeeded()
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/site.png` })
  await extra.getByRole('button').click()
  await expect(page).toHaveURL(/category=gallery/)

  await signIn(page, { userId: USER_ID, eventId: EVENT_ID, roles: ['USER'], packages: [] })
  await page.goto('/mk/dashboard/events/packages')
  await page.locator('.package-card .add-cart-btn').click()
  // No gallery yet: nothing for extra space to extend.
  await expect(page.getByTestId('add-on-s1')).toHaveCount(0)
  await expect(extra).toContainText('2.000')
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/panel.png`, fullPage: true })
  await extra.getByRole('button').click()
  await page.locator('.package-card .add-cart-btn').click()
  await expect(page.getByTestId('add-on-s1')).toBeVisible()
})
