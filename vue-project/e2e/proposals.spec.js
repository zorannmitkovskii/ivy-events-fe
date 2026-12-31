/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** An offer is written line by line, given to the client, and its change is another version (AG-70). */
const USER = '11111111-1111-1111-1111-111111111111'

/** What the server answers for the same lines. */
function reckon({ lines = [], discountPercent }) {
  const amounts = lines.map((line) => line.quantity * line.unitPrice)
  const of = (extra) => lines.reduce((sum, line, i) => sum + (line.extra === extra ? amounts[i] : 0), 0)
  const discount = (of(false) * (discountPercent ?? 0)) / 100
  return { lines: amounts, subtotal: of(false), discount, discounted: of(false) - discount, extras: of(true), total: of(false) - discount + of(true), cost: 0 }
}

for (const width of [360, 1280]) {
  test(`two lines of 1.500 less 10% are 2.700, and a change after sending is version 2 (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    const offers = []
    await page.route('**/v1/api/**', async (route) => {
      const request = route.request()
      const method = request.method()
      const path = new URL(request.url()).pathname.replace('/v1/api', '')
      const wrapped = (data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data }) })
      const keep = (id, version, body) => ({ id, version, status: 'DRAFT', ...body, totals: reckon(body), agencyFee: reckon(body).total })
      if (path === '/crm/leads') return wrapped([{ id: 'lead-1', name: 'Свадба Ристески', stage: 'INQUIRY' }])
      if (path === '/crm/proposals/totals') return wrapped(reckon(request.postDataJSON()))
      if (path === '/crm/leads/lead-1/proposals') {
        if (method === 'POST') offers.unshift(keep('o-1', 1, request.postDataJSON()))
        return wrapped(method === 'POST' ? offers[0] : offers)
      }
      if (path === '/crm/proposals/o-1/send') { offers[0].status = 'SENT'; return wrapped(offers[0]) }
      if (path === '/crm/proposals/o-1' && method === 'PUT') { offers.unshift(keep('o-2', 2, request.postDataJSON())); return wrapped(offers[0]) }
      if (path === '/me/privileges') return wrapped([{ type: 'AGENCY', owner: true, privileges: ['agency:dashboard', 'agency:crm', 'agency:crm-edit', 'agency:finance'] }])
      return wrapped(null)
    })
    await page.addInitScript(() => {
      localStorage.setItem('cookie_consent', 'declined')
      localStorage.setItem('cookie_consent_version', '2')
    })
    await signIn(page, { userId: USER, eventId: 'none', lang: 'mk', roles: ['AGENCY', 'USER'] })
    await page.goto('/mk/agency/pipeline')

    await page.getByTestId('offers-lead-1').click()
    await page.getByTestId('offer-new').click()
    await page.getByTestId('offer-title').fill('Целосна организација')
    await page.getByTestId('offer-add-line').click()
    for (const [index, name] of ['Декорација', 'Музика'].entries()) {
      const line = page.getByTestId('offer-line').nth(index)
      await line.getByLabel('Ставка', { exact: true }).fill(name)
      await line.getByLabel('Цена', { exact: true }).fill('1500')
    }
    await page.getByTestId('offer-discount').fill('10')
    await expect(page.getByTestId('offer-totals').locator('dd.total')).toContainText('2.700')
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/offer-form-${width}.png` })
    await page.getByTestId('offer-save').click()

    await expect(page.getByTestId('offer')).toContainText('2.700')
    await page.getByTestId('offer-send').click()
    await page.locator('.ivy-modal__footer').getByRole('button', { name: 'Означи како доставена' }).click()
    await expect(page.getByTestId('offer')).toContainText('Доставена')
    await page.getByTestId('offer-edit-1').click()
    await page.getByTestId('offer-discount').fill('0')
    await expect(page.getByTestId('offer-totals').locator('dd.total')).toContainText('3.000')
    await page.getByTestId('offer-save').click()
    await expect(page.getByTestId('offer')).toHaveCount(2)
    await expect(page.getByTestId('offer').nth(1)).toContainText('2.700')
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/offers-${width}.png` })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })
}
