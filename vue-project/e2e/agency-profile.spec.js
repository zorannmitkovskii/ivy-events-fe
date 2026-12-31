/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** The agency's business profile and whom its order is made out to (AG-47). */

const USER = '11111111-1111-1111-1111-111111111111'
const EVENT = '8924484d-ff82-43f2-b8e2-405813312db9'
const buyer = { companyName: 'Бршлен ДООЕЛ', taxId: '4030001234567', address: 'Ленинова 1', city: 'Битола', vatPayer: true }

async function open(page, path, width = 1280) {
  await page.setViewportSize({ width, height: 900 })
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route('**/v1/api/**', (route) => {
    const at = new URL(route.request().url()).pathname
    const json = (data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) })
    if (at.endsWith('/agency/profile')) {
      if (route.request().method() === 'PUT') {
        return json({ success: false, message: 'x', data: { status: 400, errorCode: 'BR_VALIDATION_FAILED', detail: 'x', validationErrors: { taxId: 'thirteenDigits' } } }, 400)
      }
      return json({ success: true, data: { shown: { name: 'Бршлен настани', phone: '070 111 222', city: 'Скопје' }, published: true, billing: buyer, billingSaved: true } })
    }
    if (at.endsWith('/order-buyer')) return json({ success: true, data: { buyer, mayEdit: true } })
    if (at.endsWith(`/events/${EVENT}`)) return json({ id: EVENT, name: 'Ана и Марко', categoryType: 'WEDDING', status: 'ACTIVE', date: '2027-06-12' })
    if (/\/(events|guests|event-tables|workspace)$/.test(at)) return json([])
    return json({ success: true, message: null, data: null })
  })
  await page.route('**/public/packages/category/**', (route) => route.fulfill({ status: 200, contentType: 'application/json',
    body: JSON.stringify([{ id: 'p1', packageType: 'INV_PRO', name: 'Pro', price: 1500, currentPrice: 1500, currency: 'MKD', features: [] }]) }))
  await signIn(page, { userId: USER, eventId: EVENT, roles: ['USER', 'AGENCY'] })
  await page.goto(path)
}

const shot = async (page, name) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true })

for (const width of [1280, 375]) {
  test(`the profile says what is public, and a failed save keeps the fields (${width})`, async ({ page }) => {
    await open(page, '/mk/agency/settings?tab=profile', width)
    await expect(page.getByTestId('profile-public')).toContainText('Јавно')
    await page.getByTestId('public-address').fill('Македонија 5')
    await expect(page.getByTestId('profile-seen')).toContainText('Македонија 5')
    await expect(page.getByTestId('profile-seen')).not.toContainText('Ленинова')
    await page.getByTestId('billing-taxId').fill('12')
    await page.getByTestId('profile-save').click()
    await expect(page.getByText('Внесете 13 цифри.')).toBeVisible()
    await expect(page.getByTestId('public-address')).toHaveValue('Македонија 5')
    await shot(page, `agency-profile-${width}`)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  })
}

test('the order says whom the invoice is made out to before it is paid', async ({ page }) => {
  await open(page, '/mk/dashboard/events/packages', 375)
  await page.locator('.add-cart-btn').first().click()
  await expect(page.getByTestId('order-buyer')).toContainText('Бршлен ДООЕЛ')
  await expect(page.getByTestId('order-buyer').getByRole('link')).toHaveAttribute('href', '/mk/agency/settings?tab=profile')
  await shot(page, 'order-buyer')
})
