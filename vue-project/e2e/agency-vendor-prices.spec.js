/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** An agency's own prices: an expired one is marked, an event keeps what was agreed, a client gets nothing (AG-84). */
const EVENT = '8924484d-ff82-43f2-b8e2-405813312db9'
const VENDOR = { id: 'v1', name: 'Кетеринг Вкус', type: 'CATERING', city: 'Скопје', favourite: false, archived: false, vendorId: null, profile: null }
const price = (over) => ({ id: 'p1', agencyVendorId: 'v1', service: 'Мени по гостин', unit: 'PERSON', price: 1200, currency: 'MKD', minimum: 50,
  validFrom: null, validUntil: '2099-12-31', cancellationTerms: 'Без надомест до 30 дена пред настанот', state: 'VALID', ...over })

async function open(page, path, roles, width) {
  await page.setViewportSize({ width, height: 900 })
  const state = { prices: [price({}), price({ id: 'p2', service: 'Коктел', state: 'EXPIRED', validUntil: '2026-01-31' })], taken: [], asked: [] }
  await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
  await page.route('**/v1/api/**', (route) => {
    const request = route.request()
    const url = new URL(request.url()).pathname.replace('/v1/api', '')
    const method = request.method()
    state.asked.push(url)
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
    const ok = (data) => json({ success: true, data })
    if (url === '/agency/vendors') return ok([VENDOR])
    if (url === '/agency/vendors/prices') return ok(state.prices)
    if (url === '/agency/vendors/v1/prices') { state.prices.push(price({ id: 'p3', ...request.postDataJSON() })); return ok(state.prices.at(-1)) }
    if (url.endsWith('/booking')) {
      const { status, ...rest } = request.postDataJSON()
      Object.assign(state.taken[0], rest, { state: status, confirmedAt: status === 'CONFIRMED' ? '2026-12-31T10:00:00Z' : null })
      return ok(state.taken)
    }
    if (url.endsWith('/agency-services/t1/budget')) {
      const { advance, dueDate } = request.postDataJSON()
      state.taken[0].budget = { agreed: 30000, paid: advance, left: 30000 - advance, dueDate }
      return ok(state.taken)
    }
    if (url.endsWith('/agency-services/t1/advance')) {
      Object.assign(state.taken[0], { advanceOutcome: request.postDataJSON().outcome, advanceUndecided: false })
      return ok(state.taken)
    }
    if (url.endsWith('/agency-services') && method === 'POST') {
      const { quantity } = request.postDataJSON()
      state.taken.push({ id: 't1', vendorName: VENDOR.name, service: 'Мени по гостин', unit: 'PERSON', unitPrice: 1200, quantity, amount: 1200 * quantity, currency: 'MKD', cancellationTerms: null, agreedOn: '2026-12-31', state: 'ASKED', date: '2099-06-12', conflicts: [] })
      return ok(state.taken)
    }
    if (url.endsWith('/agency-services')) return ok(state.taken)
    if (url === `/events/${EVENT}`) return json({ id: EVENT, name: 'Ана & Марко', status: 'ACTIVE', categoryType: 'WEDDING', date: '2099-06-12' })
    if (url === '/public/vendors') return ok({ content: [], totalElements: 0 })
    if (url === '/analytics/agency/vendors') return ok({ engagements: [] })
    return ok(url === '/events' || url === '/public/vendor-types' ? [] : null)
  })
  await signIn(page, { userId: '11111111-1111-1111-1111-111111111111', eventId: EVENT, roles, packages: ['INV_PREMIUM'] })
  await page.goto(path)
  return state
}
const fits = (page, width) => page.evaluate(() => document.documentElement.scrollWidth).then((all) => expect(all).toBeLessThanOrEqual(width))
const shot = async (page, name) => { if (process.env.SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }) } }

for (const width of [1280, 375]) {
  test(`the price list marks what expired and takes a new price (${width})`, async ({ page }) => {
    const state = await open(page, '/mk/agency/vendors', ['AGENCY', 'USER'], width)
    await page.getByTestId('own-vendor-prices').click()
    const dialog = page.locator('.ivy-modal')
    await expect(dialog.getByTestId('vendor-price').filter({ hasText: 'Коктел' })).toContainText('Истечена')
    await expect(dialog.getByTestId('vendor-price').filter({ hasText: 'Мени по' })).not.toContainText('Истечена')
    await shot(page, `prices-${width}`)
    await dialog.getByTestId('price-add').click()
    await dialog.locator('#price-service').fill('Кафе служба')
    await dialog.locator('#price-price').fill('90')
    await dialog.locator('#price-unit').selectOption('PERSON')
    await shot(page, `price-form-${width}`)
    await dialog.getByRole('button', { name: 'Зачувај' }).click()
    await expect(dialog.getByTestId('vendor-price')).toHaveCount(3)
    expect(state.prices[2]).toMatchObject({ price: 90, minimum: null, validUntil: null })
    await fits(page, width)
  })

  test(`only a valid price is taken for an event, from its minimum up (${width})`, async ({ page }) => {
    await open(page, '/mk/dashboard/events/quotes', ['AGENCY', 'USER'], width)
    await page.getByTestId('service-take').click()
    const dialog = page.locator('.ivy-modal')
    await expect(dialog.locator('#take-price option')).toHaveCount(1)
    await expect(dialog.locator('#take-quantity')).toHaveValue('50')
    await dialog.locator('#take-quantity').fill('40')
    await dialog.getByRole('button', { name: 'Зачувај' }).click()
    await expect(dialog.getByRole('alert')).toContainText('50')
    await dialog.locator('#take-quantity').fill('80')
    await expect(dialog.getByTestId('take-total')).toContainText('96.000')
    await dialog.getByRole('button', { name: 'Зачувај' }).click()
    await expect(page.getByTestId('agency-service')).toContainText('96.000')
    await fits(page, width)
    await shot(page, `event-services-${width}`)
  })

  test(`a confirmed service goes to the budget and a cancelled one asks about its advance (${width})`, async ({ page }) => {
    const state = await open(page, '/mk/dashboard/events/calendar', ['AGENCY', 'USER'], width)
    state.taken.push({ id: 't1', vendorName: 'Студио Кадар', service: 'Фотографија', unit: 'PACKAGE', unitPrice: 30000, quantity: 1, amount: 30000, currency: 'MKD', cancellationTerms: null, agreedOn: '2026-12-31',
      state: 'CONFIRMED', date: '2099-06-12', confirmedBy: 'Петар', confirmedAt: '2026-12-31T10:00:00Z', conflicts: [], budget: null, advanceUndecided: false })
    await page.goto('/mk/dashboard/events/quotes')
    const row = page.getByTestId('agency-service')
    await row.getByTestId('service-to-budget').click()
    const dialog = page.locator('.ivy-modal')
    await dialog.locator('#budget-advance').fill('40000')
    await dialog.getByRole('button', { name: 'Зачувај' }).click()
    await expect(dialog.getByRole('alert')).toContainText('повеќе од договореното')
    await dialog.locator('#budget-advance').fill('10000')
    await expect(dialog.getByTestId('budget-left')).toHaveText('20.000 ден.')
    await shot(page, `to-budget-${width}`)
    await dialog.getByRole('button', { name: 'Зачувај' }).click()
    await expect(row.getByTestId('service-budget')).toContainText('платено 10.000 ден., остануваат 20.000 ден.')
    await expect(row.getByTestId('service-to-budget')).toHaveCount(0)

    Object.assign(state.taken[0], { state: 'CANCELLED', advanceUndecided: true, budget: { agreed: 10000, paid: 10000, left: 0, dueDate: null } })
    await page.reload()
    await shot(page, `advance-decide-${width}`)
    await row.getByRole('button', { name: 'Останува трошок' }).click()
    await page.getByTestId('confirm-ok').click()
    await expect(row).toContainText('Авансот останува трошок')
    await expect(row.getByTestId('advance-decide')).toHaveCount(0)
    await fits(page, width)
  })

  test(`a term is held, confirmed and asked for again (${width})`, async ({ page }) => {
    const state = await open(page, '/mk/dashboard/events/quotes', ['AGENCY', 'USER'], width)
    state.taken.push({ id: 't1', vendorName: 'Студио Кадар', service: 'Фотографија', unit: 'PACKAGE', unitPrice: 30000, quantity: 1, amount: 30000, currency: 'MKD', cancellationTerms: null, agreedOn: '2026-12-31',
      state: 'DATE_CHANGED', date: '2099-05-01', from: '18:00:00', to: '02:00:00', resource: 'Екипа 1', confirmedBy: 'Петар', conflicts: [{ event: null, date: '2099-05-01', from: '20:00:00', to: '23:00:00' }] })
    await page.goto('/mk/dashboard/events/calendar')
    await expect(page.getByTestId('unconfirmed-terms')).toContainText('Непотврдено за новиот датум')
    await page.getByRole('link', { name: 'Кон добавувачите' }).click()
    const row = page.getByTestId('agency-service')
    await expect(row).toContainText('Побарајте повторна потврда')
    await expect(row.getByTestId('service-conflict')).toContainText('друг настан на агенцијата, 01.05.2099, 20:00–23:00')
    await shot(page, `booking-row-${width}`)
    await row.getByTestId('service-book').click()
    const dialog = page.locator('.ivy-modal')
    await expect(dialog.locator('#booking-date')).toHaveValue('12/06/2099')
    await dialog.locator('#booking-status').selectOption('CONFIRMED')
    await dialog.getByRole('button', { name: 'Зачувај' }).click()
    await expect(dialog.getByRole('alert')).toContainText('кој кај добавувачот')
    await dialog.locator('#booking-by').fill('Марта')
    await shot(page, `booking-form-${width}`)
    await dialog.getByRole('button', { name: 'Зачувај' }).click()
    await expect(row).toContainText('Потврди: Марта')
    expect(state.taken[0]).toMatchObject({ date: '2099-06-12', from: '18:00', to: '02:00', holdUntil: null })
    await fits(page, width)
    await page.goto('/mk/dashboard/events/calendar')
    await expect(page.locator('.month-head')).toBeVisible()
    await expect(page.getByTestId('unconfirmed-terms')).toHaveCount(0)
  })
}

test('a couple on the same page neither sees nor asks for them', async ({ page }) => {
  const state = await open(page, '/mk/dashboard/events/quotes', ['USER'], 1280)
  await expect(page.locator('.comparison h1')).toBeVisible()
  await page.waitForTimeout(500)
  await expect(page.getByTestId('agency-services')).toHaveCount(0)
  expect(state.asked.filter((url) => /agency-services|agency\/vendors/.test(url))).toEqual([])
})
