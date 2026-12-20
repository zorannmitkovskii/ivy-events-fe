import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/**
 * Dashboard pages speak the page's language (QA 19.12.2026).
 *
 * <p>On production: the menu page printed the server's English sentence,
 * the packages page filled each card with one giant tick and named packages
 * by code, the discount box answered in English, and settings showed the
 * category as "WEDDING" with no Albanian option.
 */

const USER_ID = '11111111-1111-1111-1111-111111111111'
const EVENT_ID = '8924484d-ff82-43f2-b8e2-405813312db9'
const EVENT = { id: EVENT_ID, name: 'Тест', categoryType: 'WEDDING', lang: 'mk', date: '2027-06-12' }

const json = (route, status, body) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

async function open(page, path, routes) {
  await page.route(/\/(v1\/api|public)\//, (route) => {
    const url = new URL(route.request().url())
    for (const [match, answer] of routes) if (url.pathname.includes(match)) return answer(route)
    if (url.pathname.endsWith('/events/workspace')) return json(route, 200, [])
    if (url.pathname.endsWith(`/events/${EVENT_ID}`)) return json(route, 200, EVENT)
    return json(route, 200, { success: true, data: null })
  })
  await page.addInitScript(() => {
    localStorage.setItem('cookie_consent', 'declined')
    localStorage.setItem('cookie_consent_version', '2')
  })
  await signIn(page, { userId: USER_ID, eventId: EVENT_ID, roles: ['USER'] })
  await page.goto(path)
}

test('the menu page explains that no restaurant is booked yet, in Macedonian', async ({ page }) => {
  await open(page, '/mk/dashboard/events/catering', [
    ['/catering', (route) => json(route, 400, {
      success: false,
      message: `Event ${EVENT_ID} has no venue booked yet, so there is nothing to choose from`,
      data: { status: 400, errorCode: 'VAL_INVALID_ARGUMENT' },
    })],
  ])

  await expect(page.getByText('Сè уште немате резервирано ресторан.', { exact: false })).toBeVisible()
  await expect(page.locator('main')).not.toContainText('has no venue booked')
})

test('package cards list their features with small ticks, and the cart names the package', async ({ page }) => {
  const feature = (id, name) => ({ id, name, included: true })
  const pkg = (id, type, price, features) => ({ id, name: type.split('_').pop(), packageType: type, price, currency: 'MKD', features })
  await open(page, '/mk/dashboard/events/packages', [
    ['/public/packages/category/', (route) => json(route, 200, [
      pkg('w1', 'INV_BASIC', 2999, [feature('f1', 'RSVP форма')]),
      pkg('w2', 'INV_PRO', 4999, [feature('f2', 'Распоред по маси')]),
    ])],
    ['/public/discounts/validate', (route) => json(route, 200, { valid: false, message: 'Invalid discount code' })],
  ])

  const card = page.locator('.package-card').first()
  await expect(card).toContainText('RSVP форма')
  const tick = card.locator('.feature svg').first()
  const box = await tick.boundingBox()
  expect(box.width).toBeLessThanOrEqual(20)
  await expect(page.locator('.page-eyebrow')).toHaveText('Пакети')

  await card.getByRole('button', { name: /Додади во кошничка/ }).click()
  await expect(page.locator('.cart-item-type')).toHaveText('Покана Basic')

  await page.getByPlaceholder('Внесете код за попуст').fill('NEMA')
  await page.getByRole('button', { name: 'Примени' }).click()
  await expect(page.locator('.discount-error')).toHaveText('Невалиден код за попуст')
})

test('settings name the category and offer Albanian', async ({ page }) => {
  await open(page, '/mk/dashboard/events/settings', [])

  await expect(page.locator('#s-category')).toHaveValue('Свадба')
  await expect(page.locator('#s-lang option[value="sq"]')).toHaveCount(1)
})

test('a typed /mk/login lands on the sign-in page instead of "not found"', async ({ page }) => {
  await page.goto('/mk/login?redirect=%2Fmk%2Fdashboard')
  await expect(page).toHaveURL(/\/mk\/auth\/login\?redirect=(%2F|\/)mk(%2F|\/)dashboard$/)
  await page.goto('/en/signup')
  await expect(page).toHaveURL(/\/en\/auth\/signup$/)
})
