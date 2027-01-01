/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** The agency's client pays for the event by a link (AG-26). */

const EVENT = '8924484d-ff82-43f2-b8e2-405813312db9'
const TOKEN = 'kluch-123'
const offer = (status, extra) => ({ status, event: 'Ана и Марко', agency: 'Бршлен', expiresAt: '2027-01-09T10:00:00Z', amount: 3499, currency: 'MKD',
  items: [{ name: { mk: 'Про', en: 'Pro', sq: 'Pro' }, price: 3499 }], ...extra })
const shot = async (page, name) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true })
const fits = async (page, width) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)

async function answers(page, width, given) {
  const sent = []
  await page.setViewportSize({ width, height: 900 })
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route('**/v1/api/**', (route) => {
    const request = route.request()
    const at = new URL(request.url()).pathname
    const ask = `${request.method()} ${at.split('/v1/api')[1]}`
    if (request.method() !== 'GET') sent.push([ask, request.postData() ? request.postDataJSON() : null])
    const answer = typeof given[ask] === 'function' ? given[ask]() : given[ask]
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (answer?.refused) return json({ success: false, data: answer.refused }, answer.refused.status)
    if (answer !== undefined) return json({ success: true, data: answer })
    if (at.endsWith(`/events/${EVENT}`)) return json({ id: EVENT, name: 'Ана и Марко', categoryType: 'WEDDING', status: 'DRAFT', date: '2027-06-12' })
    if (/\/(events|guests|event-tables|workspace)$/.test(at)) return json([])
    return json({ success: true, data: null })
  })
  return sent
}

for (const width of [1280, 375]) {
  test(`the client sees the price, pays on their own name and comes back to the same page (${width})`, async ({ page }) => {
    let status = 'OPEN'
    const at = `/public/payment-links/${TOKEN}`
    const sent = await answers(page, width, { [`GET ${at}`]: () => offer(status), [`POST ${at}`]: { paymentUrl: 'https://bank.test/pay', fields: { Details2: 'ref-9' } } })
    await page.route('https://bank.test/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<h1>bank</h1>' }))
    await page.goto(`/mk/pay/${TOKEN}`)
    await expect(page.getByTestId('pay-link-total')).toContainText('3.499')
    await page.getByTestId('pay-name').fill('Ана Петрова')
    await page.getByTestId('pay-email').fill('ana@example.com')
    await page.getByTestId('pay-firm').check()
    await page.getByTestId('pay-company').fill('Ана ДООЕЛ')
    await page.getByTestId('pay-tax').fill('4030001234567')
    await page.getByTestId('pay-address').fill('Илинденска 2')
    await page.getByTestId('pay-city').fill('Битола')
    await shot(page, `pay-link-${width}`)
    await fits(page, width)
    await page.getByTestId('pay-link-pay').click()
    await expect(page.getByRole('heading', { name: 'bank' })).toBeVisible()
    expect(sent[0][1]).toMatchObject({ name: 'Ана Петрова', taxId: '4030001234567', amount: 3499 })

    await page.goto('/mk/payment/result?ref=ref-9')
    await expect(page.getByTestId('pay-link-not-paid')).toBeVisible()
    status = 'PAID'
    await page.goto('/mk/payment/result?ref=ref-9')
    await expect(page.getByTestId('pay-link-PAID')).toBeVisible()
  })

  test(`the agency makes the link, copies it and takes it back (${width})`, async ({ page }) => {
    const at = `/events/${EVENT}/payment-link`
    const sent = await answers(page, width, {
      [`GET /events/${EVENT}/add-ons`]: { packages: [], onSale: [], owned: [], upgradeCredits: {}, notSold: [] }, [`GET ${at}`]: null, [`DELETE ${at}`]: null,
      [`POST ${at}`]: { status: 'OPEN', createdAt: '2027-01-02T10:00:00Z', expiresAt: '2027-01-09T10:00:00Z', packages: ['INV_PRO'], addOns: 0, token: TOKEN },
    })
    await page.route('**/public/packages/category/**', (route) => route.fulfill({ status: 200, contentType: 'application/json',
      body: JSON.stringify([{ id: 'p1', packageType: 'INV_PRO', name: 'Pro', price: 3499, currentPrice: 3499, currency: 'MKD', features: [] }]) }))
    await signIn(page, { userId: '11111111-1111-1111-1111-111111111111', eventId: EVENT, roles: ['USER', 'AGENCY'] })
    await page.goto('/mk/dashboard/events/packages')
    await page.locator('.add-cart-btn').first().click()
    await page.getByTestId('client-pays').click()
    await expect(page.getByTestId('pay-link-address')).toHaveValue(new RegExp(`/mk/pay/${TOKEN}$`))
    expect(sent.find(([ask]) => ask === `POST ${at}`)[1]).toEqual({ packageTypes: ['INV_PRO'], addOnIds: [] })
    await shot(page, `pay-link-agency-${width}`)
    await fits(page, width)
    await page.getByTestId('pay-link-revoke').click()
    await expect(page.getByTestId('client-pay-link')).toHaveCount(0)
  })
}

test('a link that no longer works charges nobody and says whom to ask', async ({ page }) => {
  await answers(page, 375, { [`GET /public/payment-links/${TOKEN}`]: offer('EXPIRED', { items: [], amount: null, currency: null }) })
  await page.goto(`/sq/pay/${TOKEN}`)
  await expect(page.getByTestId('pay-link-EXPIRED')).toBeVisible()
  await expect(page.getByTestId('pay-link-pay')).toHaveCount(0)
})
