/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** An agency pays for its plan and its events by card or by invoice (AG-18, AG-20), and Ivy's administrator sets where to. */

const USER = '11111111-1111-1111-1111-111111111111'
const EVENT = '8924484d-ff82-43f2-b8e2-405813312db9'
const buyer = { companyName: 'Бршлен ДООЕЛ', taxId: '4030001234567', address: 'Ленинова 1', city: 'Битола', vatPayer: true }
const bank = { payee: 'ЗМ ТЕСТ ДООЕЛ', bankName: 'Тест банка', account: '300000000000000' }
const paper = (extra) => ({ paymentId: 'p-1', reference: '47830f59a1', what: 'Ivy Events, пакет за агенција (годишно)', provider: 'BANK_TRANSFER', status: 'PENDING',
  amount: 19900, currency: 'MKD', period: 'YEAR', hasProforma: true, hasInvoice: false, ...extra })

async function open(page, path, { width = 1280, roles = ['USER', 'AGENCY'], answers = {} } = {}) {
  const sent = []
  await page.setViewportSize({ width, height: 900 })
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route('**/v1/api/**', (route) => {
    const request = route.request()
    const at = new URL(request.url()).pathname
    const json = (data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) })
    const ask = `${request.method()} ${at.split('/v1/api')[1]}`
    if (request.method() !== 'GET') sent.push([ask, request.postData() ? request.postDataJSON() : null])
    if (answers[ask] !== undefined) {
      const answer = typeof answers[ask] === 'function' ? answers[ask]() : answers[ask]
      return answer?.refused ? json({ success: false, data: answer.refused }, answer.refused.status) : json({ success: true, data: answer })
    }
    if (at.endsWith('/order-buyer')) return json({ success: true, data: { buyer, mayEdit: true } })
    if (at.endsWith('/crm/agency/plan')) return json({ success: true, data: { tier: 'FREE', active: true, activeEvents: 1, eventLimit: 1, draftEvents: 0 } })
    if (at.endsWith(`/events/${EVENT}`)) return json({ id: EVENT, name: 'Ана и Марко', categoryType: 'WEDDING', status: 'DRAFT', date: '2027-06-12' })
    if (/\/(events|guests|event-tables|workspace)$/.test(at)) return json([])
    return json({ success: true, message: null, data: null })
  })
  await page.route('**/public/packages/category/**', (route) => route.fulfill({ status: 200, contentType: 'application/json',
    body: JSON.stringify([{ id: 'p1', packageType: 'INV_PRO', name: 'Pro', price: 1500, currentPrice: 1500, currency: 'MKD', features: [] }]) }))
  await signIn(page, { userId: USER, eventId: EVENT, roles })
  await page.goto(path)
  return sent
}

const shot = async (page, name) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true })
const fits = async (page, width) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)

for (const width of [1280, 375]) {
  test(`the agency's year costs ten months and is ordered by invoice (${width})`, async ({ page }) => {
    let documents = []
    const view = () => ({ tier: 'FREE', active: true, withoutEnd: false, prices: { month: 1990, year: 19900, active: true }, bank, buyer, terms: [], documents })
    const sent = await open(page, '/mk/agency/settings?tab=plan', { width, answers: {
      'GET /crm/agency/billing': view,
      'POST /crm/agency/billing/checkout': () => { documents = [paper()]; return { paymentId: 'p-1', reference: '47830f59a1', amount: 19900, currency: 'MKD', redirect: null, bank } },
    } })
    await expect(page.getByTestId('agency-price-MONTH')).toContainText('1.990')
    await expect(page.getByTestId('agency-price-YEAR')).toContainText('19.900')
    await page.getByTestId('agency-pay-invoice').click()
    await expect(page.getByTestId('bank-result')).toContainText('300000000000000')
    await expect(page.getByTestId('bank-result')).toContainText('47830f59a1')
    await expect(page.getByTestId('agency-documents')).toContainText('Чека уплата')
    expect(sent.find(([ask]) => ask.endsWith('/checkout'))[1]).toEqual({ period: 'YEAR', method: 'INVOICE', amount: 19900, lang: 'mk' })
    await shot(page, `agency-plan-${width}`)
    await fits(page, width)
  })

  test(`an event's package is ordered by invoice and can be given up (${width})`, async ({ page }) => {
    const at = `/events/${EVENT}/payments/invoice`
    const waiting = { paymentId: 'p-2', reference: 'abcdef1234', amount: 1500, currency: 'MKD', bank }
    const sent = await open(page, '/mk/dashboard/events/packages', { width, answers: {
      [`GET /events/${EVENT}/add-ons`]: { packages: [], onSale: [], owned: [], upgradeCredits: {}, notSold: [], agencyPercent: 30 }, [`GET ${at}`]: { offered: true, waiting: null }, [`POST ${at}`]: waiting, [`DELETE ${at}`]: null,
    } })
    await page.locator('.add-cart-btn').first().click()
    await page.getByTestId('pay-by-invoice').scrollIntoViewIfNeeded()
    await shot(page, `event-invoice-cart-${width}`)
    await page.getByTestId('pay-by-invoice').click()
    await expect(page.getByTestId('order-review')).toContainText('Ана и Марко')
    await expect(page.getByTestId('order-review')).toContainText('Бршлен ДООЕЛ')
    await expect(page.getByTestId('review-method')).toHaveText('Фактура')
    await expect(page.getByTestId('review-total')).toHaveText('1050 MKD')
    await shot(page, `order-review-${width}`)
    await page.getByTestId('review-cancel').click()
    expect(sent.filter(([ask]) => ask.startsWith('POST'))).toEqual([])
    await page.getByTestId('pay-by-invoice').click()
    await page.getByTestId('review-confirm').click()
    await expect(page.getByTestId('invoice-waiting')).toContainText('abcdef1234')
    expect(sent.find(([ask]) => ask === `POST ${at}`)[1]).toMatchObject({ packageTypes: ['INV_PRO'], amount: 1050, lang: 'mk' })
    await shot(page, `event-invoice-${width}`)
    await fits(page, width)
    await page.getByTestId('invoice-cancel').click()
    await page.getByTestId('invoice-cancel-yes').click()
    await expect(page.getByTestId('invoice-waiting')).toHaveCount(0)
  })
}

test('money that is in and not switched on leaves nothing to pay with (AST-02)', async ({ page }) => {
  const view = { tier: 'FREE', active: true, withoutEnd: false, prices: { month: 1990, year: 19900, active: true }, bank, buyer, terms: [], documents: [], activating: 'ab12cd34ef' }
  await open(page, '/mk/agency/settings?tab=plan', { width: 390, answers: { 'GET /crm/agency/billing': view } })
  await expect(page.getByTestId('paid-activating')).toContainText('Уплатата е примена. Активацијата е во тек.')
  await expect(page.getByTestId('paid-activating')).toContainText('ab12cd34ef')
  await expect(page.getByTestId('agency-pay-card')).toHaveCount(0)
  await expect(page.getByTestId('agency-pay-invoice')).toHaveCount(0)
  await shot(page, 'agency-activating-390')
  await fits(page, 390)

  const event = await page.context().newPage()
  await open(event, '/mk/dashboard/events/packages', { width: 390, answers: {
    [`GET /events/${EVENT}/payments/pending`]: { reference: 'ff00aa11bb', startedAt: '2027-01-01T10:00:00Z', activating: true } } })
  await expect(event.getByTestId('paid-activating')).toContainText('ff00aa11bb')
  await event.locator('.add-cart-btn').first().click()
  await expect(event.locator('.cart-total-amount')).toBeVisible()
  await expect(event.locator('.cart-checkout-btn')).toHaveCount(0)
  await expect(event.getByTestId('pay-by-invoice')).toHaveCount(0)
  await event.getByTestId('paid-activating').scrollIntoViewIfNeeded()
  await shot(event, 'event-activating-390')
  await fits(event, 390)
})

test('without Ivy’s account only the card is offered', async ({ page }) => {
  await open(page, '/mk/agency/settings?tab=plan', { answers: {
    'GET /crm/agency/billing': { tier: 'FREE', active: true, withoutEnd: false, prices: { month: 1990, year: 19900, active: true }, bank: null, buyer, terms: [], documents: [] } } })
  await expect(page.getByTestId('agency-pay-card')).toBeVisible()
  await expect(page.getByTestId('agency-pay-invoice')).toHaveCount(0)
})

test('a couple is never asked about an invoice', async ({ page }) => {
  const asked = []
  page.on('request', (request) => request.url().includes('/payments/invoice') && asked.push(request.url()))
  await open(page, '/mk/dashboard/events/packages', { roles: ['USER'] })
  await page.locator('.add-cart-btn').first().click()
  await expect(page.locator('.cart-checkout-btn')).toBeVisible()
  await expect(page.getByTestId('pay-by-invoice')).toHaveCount(0)
  expect(asked).toEqual([])
})

test('a plan not on sale says so, and a member who may not pay is told who does', async ({ page }) => {
  await open(page, '/mk/agency/settings?tab=plan', { answers: {
    'GET /crm/agency/billing': { tier: 'FREE', active: true, withoutEnd: false, prices: null, bank, buyer, terms: [], documents: [] } } })
  await expect(page.getByTestId('agency-not-sold')).toBeVisible()
  await expect(page.getByTestId('agency-pay-card')).toHaveCount(0)
  const member = await page.context().newPage()
  await open(member, '/mk/agency/settings?tab=plan', { roles: ['USER', 'AGENCY_MEMBER'], answers: {
    'GET /crm/agency/billing': { refused: { status: 403, errorCode: 'AUTHZ_ACCESS_DENIED', detail: 'x' } } } })
  await expect(member.getByTestId('agency-billing-refused')).toBeVisible()
})

test('the administrator enters the account and the agencies’ price', async ({ page }) => {
  const sent = await open(page, '/mk/admin/packages', { roles: ['ADMIN'], answers: {
    'GET /admin/billing-account': null, 'PUT /admin/billing-account': bank,
    'GET /admin/agency-plan-price': { month: 1990, year: 19900, active: false }, 'PUT /admin/agency-plan-price': { month: 2000, year: 20000, active: true },
    'GET /admin/agency-discount': { percent: 30, active: false, version: 1 }, 'PUT /admin/agency-discount': { percent: 25, active: true, version: 2 },
  } })
  await page.getByTestId('tab-billingAccount').click()
  await expect(page.getByTestId('billing-account-none')).toBeVisible()
  await page.getByTestId('account-payee').fill(bank.payee)
  await page.getByTestId('account-bank').fill(bank.bankName)
  await page.getByTestId('account-number').fill(bank.account)
  await page.getByTestId('billing-account').getByRole('button').click()
  await expect(page.getByTestId('billing-account-none')).toHaveCount(0)
  await shot(page, 'admin-account')
  await page.getByTestId('tab-agencyPlan').click()
  await page.getByTestId('agency-month').fill('2000')
  await expect(page.getByTestId('agency-year')).toContainText('20.000')
  await page.getByTestId('agency-active').check()
  await page.getByTestId('agency-plan-price').getByRole('button').click()
  await expect(page.getByTestId('agency-plan-price').getByRole('status')).toBeVisible()
  await shot(page, 'admin-agency-price')
  await page.getByTestId('discount-percent').fill('25')
  await page.getByTestId('discount-active').check()
  await page.getByTestId('agency-discount').getByRole('button').click()
  await expect(page.getByTestId('agency-discount').getByRole('status')).toBeVisible()
  await shot(page, 'admin-agency-price')
  expect(sent.filter(([ask]) => ask.startsWith('PUT')).map(([, body]) => body)).toEqual([bank, { month: 2000, active: true }, { percent: 25, active: true }])
})
