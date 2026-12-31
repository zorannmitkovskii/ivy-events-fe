/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** A vendor's work order on its own link, the replacement of one that cancelled, and the team's marks (AG-88, 89, 90). */
const EVENT = '8924484d-ff82-43f2-b8e2-405813312db9'
const service = (over) => ({ id: 't1', vendorName: 'Студио Кадар', service: 'Фотографија', unit: 'PACKAGE', unitPrice: 30000, quantity: 1, amount: 30000, currency: 'MKD', cancellationTerms: null, agreedOn: '2026-12-31',
  state: 'CONFIRMED', date: '2099-06-12', from: '16:00:00', to: '23:00:00', confirmedBy: 'Петар', confirmedAt: '2026-12-31T10:00:00Z', conflicts: [], budget: null, advanceUndecided: false, ...over })

async function open(page, path, state, width, staff = true) {
  await page.setViewportSize({ width, height: 900 })
  await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
  await page.route('**/v1/api/**', (route) => {
    const request = route.request()
    const url = new URL(request.url()).pathname.replace('/v1/api', '')
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    const ok = (data) => json({ success: true, data })
    if (url === '/me/privileges') return ok([{ type: 'AGENCY', owner: true, privileges: ['agency:dashboard', 'agency:crm', 'agency:crm-edit', 'agency:finance'] }])
    if (url === '/crm/leads') return ok([])
    if (url.endsWith('/work-orders')) return ok(state.desk)
    if (url.endsWith('/work-order')) {
      state.sent = request.postDataJSON()
      state.desk.orders = [{ serviceId: 't1', state: 'WAITING', version: 1, token: 'abc123', content: state.sent, sentAt: '2026-12-31T10:00:00Z', confirmedBy: null, confirmedAt: null, outdated: false }]
      return ok(state.desk)
    }
    if (url === '/public/work-orders/gone') return json({ success: false, message: 'x' }, 404)
    if (url === '/public/work-orders/abc123') return ok(state.sheet)
    if (url === '/public/work-orders/abc123/confirmation') { state.said = request.postDataJSON(); Object.assign(state.sheet, { confirmed: true }); return ok(state.sheet) }
    if (url.endsWith('/rating')) { state.ratings = [{ serviceId: 't1', marks: request.postDataJSON(), mine: true }]; return ok(state.ratings) }
    if (url.endsWith('/agency-services/ratings')) return ok(state.ratings || [])
    if (url === '/agency/vendors/ratings') return ok([{ vendorId: 'v1', average: 4.3, punctuality: 5, quality: 4, price: 4, count: 1, from: '2026-11-02', to: '2026-11-02',
      ratings: [{ serviceId: 't1', eventId: EVENT, event: 'Ана & Марко', service: 'Фотографија', date: '2026-11-02', marks: { punctuality: 5, quality: 4, price: 4, comment: 'Дојде порано' }, author: 'Ивана', mine: true, ratedAt: '2026-11-03T10:00:00Z' }] }])
    if (url === '/agency/vendors') return ok([{ id: 'v1', name: 'Студио Кадар', type: 'PHOTOGRAPHY', city: 'Скопје', favourite: false, archived: false, vendorId: null, profile: null }])
    if (url.endsWith('/agency-services')) return ok(state.taken)
    if (url === `/events/${EVENT}`) return json({ id: EVENT, name: 'Ана & Марко', status: 'ACTIVE', categoryType: 'WEDDING', date: '2099-06-12' })
    if (url === '/public/vendors') return ok({ content: [], totalElements: 0 })
    if (url === '/analytics/agency/vendors') return ok({ engagements: [] })
    return ok(url === '/events' || url.startsWith('/agency') || url === '/public/vendor-types' ? [] : null)
  })
  if (staff) await signIn(page, { userId: '11111111-1111-1111-1111-111111111111', eventId: EVENT, roles: ['AGENCY', 'USER'], packages: ['INV_PREMIUM'] })
  await page.goto(path)
}
const fits = (page, width) => page.evaluate(() => document.documentElement.scrollWidth).then((all) => expect(all).toBeLessThanOrEqual(width))
const shot = async (page, name) => { if (process.env.SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }) } }

for (const width of [1280, 360]) {
  test(`the agency writes the order and gets a link (${width})`, async ({ page }) => {
    const state = { taken: [service()], desk: { orders: [], papers: [{ id: 'd1', name: 'План на сала (2)' }] } }
    await open(page, '/mk/dashboard/events/quotes', state, width)
    const row = page.getByTestId('agency-service')
    await expect(row.getByRole('button', { name: /Избриши/ })).toHaveCount(0)
    await expect(row.getByTestId('service-rate')).toHaveCount(0)
    await row.getByTestId('work-order-open').click()
    const dialog = page.locator('.ivy-modal')
    await dialog.getByRole('button', { name: 'Направи линк' }).click()
    await expect(dialog.getByRole('alert')).toContainText('ѕвездичка')
    await dialog.locator('#order-place').fill('Сала Б')
    await dialog.locator('#order-contact').fill('Ивана')
    await dialog.locator('#order-phone').fill('070 111 222')
    await dialog.locator('#order-duties').fill('Сликање од доаѓање на младенците до торта')
    await dialog.getByText('План на сала (2)').click()
    await shot(page, `order-form-${width}`)
    await dialog.getByRole('button', { name: 'Направи линк' }).click()
    await expect(dialog.getByTestId('work-order-link')).toContainText('Чека потврда')
    expect(state.sent).toMatchObject({ date: '2099-06-12', arrivesAt: '16:00', files: ['d1'] })
    await dialog.locator('.link-box').scrollIntoViewIfNeeded()
    await shot(page, `order-link-${width}`)
    await dialog.getByRole('button', { name: 'Затвори' }).last().click()
    await expect(row.getByTestId('work-order-state')).toContainText('Чека потврда')
    await shot(page, `order-row-${width}`)
    await fits(page, width)
  })

  test(`the vendor reads and confirms without an account (${width})`, async ({ page }) => {
    const state = { sheet: { event: 'Ана & Марко', agency: 'Бел Ден', vendor: 'Студио Кадар', service: 'Фотографија', version: 2, confirmed: false, confirmedBefore: true, date: '2099-06-12', arrivesAt: '16:00:00', endsAt: '23:00:00',
      place: 'Сала Б', contactName: 'Ивана', contactPhone: '070 111 222', duties: 'Сликање од доаѓање\nдо торта', files: [{ id: 'd1', name: 'plan.pdf' }] } }
    await open(page, '/mk/work-order/abc123', state, width, false)
    await expect(page.getByTestId('work-order-changed')).toBeVisible()
    await page.getByRole('button', { name: 'Потврдувам' }).click()
    await expect(page.getByRole('alert')).toContainText('вашето име')
    await page.getByLabel('Вашето име').fill('Петар')
    await shot(page, `order-public-${width}`)
    await page.getByRole('button', { name: 'Потврдувам' }).click()
    await expect(page.getByTestId('work-order-done')).toBeVisible()
    expect(state.said).toEqual({ version: 2, name: 'Петар' })
    await fits(page, width)
    await page.goto('/mk/work-order/gone')
    await expect(page.getByRole('heading', { name: 'Овој налог не е достапен' })).toBeVisible()
  })

  test(`a finished service is rated and the vendor list sums it up (${width})`, async ({ page }) => {
    const state = { taken: [service({ date: '2026-11-02' })], desk: { orders: [], papers: [] } }
    await open(page, '/mk/dashboard/events/quotes', state, width)
    await page.getByTestId('service-rate').click()
    const dialog = page.locator('.ivy-modal')
    await dialog.getByRole('button', { name: 'Зачувај' }).click()
    await expect(dialog.getByRole('alert')).toBeVisible()
    for (const [mark, n] of [['punctuality', 5], ['quality', 4], ['price', 3]]) await dialog.locator(`input[name="rating-${mark}"]`).nth(n - 1).check()
    await shot(page, `rating-form-${width}`)
    await dialog.getByRole('button', { name: 'Зачувај' }).click()
    await expect(page.getByTestId('agency-service')).toContainText('точност 5, квалитет 4, цена 3')
    await page.goto('/mk/agency/vendors')
    await page.getByTestId('own-vendor-rating').click()
    await expect(dialog.getByTestId('vendor-rating')).toContainText('Дојде порано')
    await shot(page, `rating-list-${width}`)
    await fits(page, width)
  })
}
