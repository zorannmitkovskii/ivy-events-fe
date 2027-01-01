/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** An administrator puts right what went wrong with money (AG-19, AG-24). */

const AT = '/admin/corrections'
const receipt = { id: 'r-1', amount: 1500, currency: 'MKD', receivedOn: '2026-12-30', bankRef: 'IZV-1', payer: 'Непознат', note: null, status: 'OPEN', paymentReference: null, resolution: null }
const shot = async (page, name) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true })

async function open(page, path, answers, roles = ['ADMIN'], width = 1280) {
  const sent = []
  await page.setViewportSize({ width, height: 900 })
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route('**/v1/api/**', (route) => {
    const request = route.request()
    const ask = `${request.method()} ${new URL(request.url()).pathname.split('/v1/api')[1]}`
    if (request.method() !== 'GET') sent.push([ask, request.postData() ? request.postDataJSON() : null])
    const answer = typeof answers[ask] === 'function' ? answers[ask]() : answers[ask]
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: answer ?? null }) })
  })
  await signIn(page, { userId: '11111111-1111-1111-1111-111111111111', roles })
  await page.goto(path)
  return sent
}

for (const width of [1280, 375]) {
  test(`paid and not switched on, and a receipt matched to its invoice (${width})`, async ({ page }) => {
    let view = { activations: [{ paymentId: 'p-1', reference: 'abc123', amount: 4999, currency: 'MKD', customerEmail: 'a@b.mk', kind: 'SETTLEMENT', attempts: 2, since: '2027-01-01T10:00:00Z' }], receipts: [receipt] }
    const sent = await open(page, '/mk/admin/payments', {
      [`GET ${AT}`]: () => view,
      [`POST ${AT}/activations/p-1`]: () => (view = { ...view, activations: [] }),
      [`POST ${AT}/receipts/r-1/match`]: () => (view = { ...view, receipts: [{ ...receipt, status: 'MATCHED', paymentReference: 'ff00aa' }] }),
    }, ['ADMIN'], width)
    await page.getByTestId('filter-corrections').click()
    await expect(page.getByTestId('stuck')).toContainText('abc123')
    await shot(page, `corrections-${width}`)
    await page.getByTestId('stuck').getByRole('button').click()
    await expect(page.getByTestId('stuck-empty')).toBeVisible()
    await page.getByTestId('receipt-IZV-1').getByRole('button').first().click()
    await page.getByTestId('match-reference').fill('ff00aa')
    await page.getByTestId('correction-save').click()
    await expect(page.getByTestId('receipt-IZV-1')).toContainText('Поврзан (ff00aa)')
    expect(sent.map(([ask]) => ask)).toEqual([`POST ${AT}/activations/p-1`, `POST ${AT}/receipts/r-1/match`])
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  })
}

test('a refund of an ordinary payment is recorded with its reason', async ({ page }) => {
  const row = { id: 'p-9', providerOrderRef: 'aa11', provider: 'CPAY', customerEmail: 'a@b.mk', packageType: 'INV_PRO', amount: 4999, currency: 'MKD', status: 'SUCCESS', bought: ['INV_PRO'] }
  const sent = await open(page, '/mk/admin/payments', { 'GET /admin/payments': { content: [row], totalElements: 1 } })
  await page.getByTestId('row-details').first().click()
  await page.getByTestId('any-refund-aa11').click()
  await page.getByTestId('any-refund-reference').fill('R-1')
  await page.getByTestId('any-refund-note').fill('се премислија')
  await page.getByTestId('any-refund-save').click()
  await expect(page.getByTestId('awaiting-notice')).toContainText('aa11')
  expect(sent).toEqual([[`POST ${AT}/refunds/p-9`, { amount: 4999, reason: 'CUSTOMER', providerReference: 'R-1', note: 'се премислија' }]])
})

test('whoever paid is told it is being switched on, not asked to pay again', async ({ page }) => {
  await open(page, '/mk/payment/result?ref=abc123', { 'GET /payments/abc123/publication': { paymentStatus: 'PENDING', eventId: 'e-1', eventStatus: 'PENDING', published: false, activating: true } }, ['USER'])
  await expect(page.getByTestId('payment-result-title')).toHaveText('Уплатата е примена. Активацијата е во тек.')
  await expect(page.locator('.order-id')).toHaveText('Референца за поддршка: abc123')
  await expect(page.getByTestId('retry-payment')).toHaveCount(0)
  await shot(page, 'activating')
})
