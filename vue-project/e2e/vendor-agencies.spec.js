/* global process */
import { expect, test } from '@playwright/test'
import { signIn } from './support/session.js'

/** An agency and a vendor on Ivy: the invitation, the partner price, the answer in versions (VD-46 to VD-49). */
const VENDOR = '22222222-2222-2222-2222-222222222222'
const EVENT = '8924484d-ff82-43f2-b8e2-405813312db9'
const shot = async (page, name) => { if (process.env.SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }) } }
const fits = (page, width) => page.evaluate(() => document.documentElement.scrollWidth).then((all) => expect(all).toBeLessThanOrEqual(width))
const quiet = (page) => page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })

for (const width of [390, 1280]) {
  test(`the vendor accepts, prices and answers (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    const sent = []
    let status = 'INVITED'
    let prices = []
    const request = { id: 'q-1', agencyName: 'Агенција Ивена', partnershipId: 'p-1', service: 'Кетеринг', date: '2099-06-12', place: 'Охрид', guests: 120, answerBy: null, message: 'Мени со риба, молам.', askedAt: '2026-12-31T10:00:00Z', state: 'WAITING', dayBusy: true, open: true, versions: [] }
    await signIn(page, { userId: VENDOR, roles: ['VENDOR'] })
    await quiet(page)
    await page.route('**/v1/api/**', (route) => {
      const asked = route.request()
      const at = new URL(asked.url()).pathname.replace('/v1/api', '')
      const wrapped = (data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data }) })
      const write = asked.method() !== 'GET'
      if (write) sent.push({ at, body: asked.postDataJSON() })
      if (at === '/vendor-portal/me') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'v-1', name: 'Вкус', type: 'CATERING', approvalStatus: 'APPROVED', capabilities: ['CALENDAR', 'PACKAGES', 'GALLERY'] }) })
      if (at === '/me/privileges') return wrapped({ owner: true, ownerOf: ['VENDOR'], catalog: [], privileges: [] })
      if (at.endsWith('/answer')) status = 'ACCEPTED'
      if (at === '/vendor-portal/agencies' || at.endsWith('/answer')) return wrapped([{ id: 'p-1', agencyName: 'Агенција Ивена', status, invitedAt: '2026-12-31T10:00:00Z', answeredAt: status === 'ACCEPTED' ? '2026-12-31T11:00:00Z' : null }])
      if (at === '/vendor-portal/price-list') return wrapped([{ id: 's-1', name: 'Мени по гостин', basis: 'PERSON', price: 1200, currency: 'MKD', extras: [] }])
      if (at === '/vendor-portal/agencies/p-1/prices') {
        if (write) prices = asked.postDataJSON().prices.map((price) => ({ ...price, id: 'pp-1', service: 'Мени по гостин', basis: 'PERSON', state: 'VALID' }))
        return wrapped(prices)
      }
      if (at === '/vendor-portal/agencies/requests/q-1') {
        const body = asked.postDataJSON()
        return wrapped([{ ...request, state: body.answer, versions: [{ ...body, version: 1 }] }])
      }
      if (at === '/vendor-portal/agencies/requests') return wrapped(status === 'ACCEPTED' ? [request] : [])
      return wrapped(at.endsWith('/tags') ? [] : null)
    })
    await page.goto('/mk/vendor/agencies')
    await page.getByTestId('partner-accept').click()
    await page.getByTestId('partner-prices').click()
    await page.getByTestId('partner-price-s-1').fill('1000')
    await shot(page, `partner-prices-${width}`)
    await page.getByTestId('partner-prices-save').click()
    await expect(page.locator('.ivy-modal')).toHaveCount(0)
    await expect(page.getByTestId('agency-request')).toContainText('веќе има нешто')
    await page.getByTestId('agency-request-answer').click()
    await expect(page.getByTestId('reply-free')).not.toBeChecked()
    await page.getByTestId('reply-partner').selectOption('pp-1')
    await expect(page.getByTestId('reply-price')).toHaveValue('120000')
    await shot(page, `agency-reply-${width}`)
    await page.getByTestId('reply-send').click()
    await page.getByRole('button', { name: /^(Да|Потврди|Во ред|Продолжи)/ }).last().click()
    await expect(page.getByTestId('agency-request')).toContainText('120.000')
    expect(sent.at(-1)).toMatchObject({ at: '/vendor-portal/agencies/requests/q-1', body: { answer: 'OFFERED', price: 120000, currency: 'MKD', available: false } })
    await fits(page, width)
    await shot(page, `vendor-agencies-${width}`)
  })

  test(`the agency invites, reads the versions and agrees to the newer one (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    const sent = []
    let standing = []
    const card = { id: 'c-1', name: 'Кетеринг Вкус', type: 'CATERING', favourite: false, archived: false, vendorId: 'v-1', profile: { id: 'v-1', name: 'Вкус', type: 'CATERING', slug: 'vkus' } }
    const version = (n, price) => ({ quoteId: 'q-1', version: n, answer: 'OFFERED', price, currency: 'MKD', byVendor: true })
    const quote = { id: 'q-1', agencyVendorId: 'c-1', vendorName: 'Кетеринг Вкус', answer: 'OFFERED', price: 130000, currency: 'MKD', includes: 'Мени со риба', favourite: false, onIvy: true, version: 2, available: true, refused: false, versions: [version(2, 130000), version(1, 120000)] }
    let service = { id: 't1', vendorName: 'Кетеринг Вкус', service: 'Кетеринг', unit: 'PACKAGE', unitPrice: 120000, quantity: 1, amount: 120000, currency: 'MKD', agreedOn: '2026-12-31', state: 'CONFIRMED', date: '2099-06-12', confirmedBy: 'Ана', confirmedAt: '2026-12-31T10:00:00Z', conflicts: [],
      budget: { agreed: 120000, paid: 20000, left: 100000, dueDate: null }, quoteVersion: 1, newer: { version: 2, price: 130000, currency: 'MKD', difference: 10000, includes: 'Мени со риба' } }
    await quiet(page)
    await page.route('**/v1/api/**', (route) => {
      const asked = route.request()
      const at = new URL(asked.url()).pathname.replace('/v1/api', '')
      const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
      const ok = (data) => json({ success: true, data })
      if (asked.method() !== 'GET') sent.push({ at, body: asked.postDataJSON() })
      if (at === '/agency/vendors') return ok([card])
      if (at === '/agency/vendors/c-1/partnership') standing = [{ agencyVendorId: 'c-1', status: 'INVITED', since: '2026-12-31T10:00:00Z' }]
      if (at.includes('/partnership')) return ok(standing)
      if (at === '/agency/vendors/partner-prices') return ok([{ id: 'pp-1', agencyVendorId: 'c-1', serviceId: 's-1', service: 'Мени по гостин', basis: 'PERSON', price: 1000, currency: 'MKD', minimum: 50, state: 'VALID' }])
      if (at === '/agency/vendors/prices') return ok([])
      if (at.endsWith('/newer')) service = { ...service, amount: 130000, unitPrice: 130000, quoteVersion: 2, newer: null, budget: { agreed: 130000, paid: 20000, left: 110000 } }
      if (at.endsWith('/agency-services') || at.endsWith('/newer')) return ok([service])
      if (at.endsWith('/agency-quotes')) return ok([{ id: 'r-1', service: 'Кетеринг', eventDate: '2099-06-12', quotes: [quote] }])
      if (at === `/events/${EVENT}`) return json({ id: EVENT, name: 'Ана & Марко', status: 'ACTIVE', categoryType: 'WEDDING', date: '2099-06-12' })
      if (at === '/public/vendors') return ok({ content: [], totalElements: 0 })
      if (at === '/analytics/agency/vendors') return ok({ engagements: [] })
      return ok(at === '/events' || at === '/public/vendor-types' ? [] : null)
    })
    await signIn(page, { userId: '11111111-1111-1111-1111-111111111111', eventId: EVENT, roles: ['AGENCY', 'USER'], packages: ['INV_PREMIUM'] })
    const yes = () => page.getByRole('button', { name: /^(Да|Потврди|Во ред|Продолжи)/ }).last().click()

    await page.goto('/mk/agency/vendors')
    await page.getByTestId('own-vendor-invite').click()
    await yes()
    await expect(page.getByTestId('own-vendor-standing')).toContainText('чека одговор')
    await shot(page, `own-vendor-${width}`)
    await page.getByTestId('own-vendor-prices').click()
    await page.getByTestId('partner-copy').click()
    await expect(page.locator('#price-price')).toHaveValue('1000')
    await expect(page.locator('#price-unit')).toHaveValue('PERSON')

    await page.goto('/mk/dashboard/events/quotes')
    const row = page.getByTestId('quote-row')
    await expect(row).toContainText('верзија 2')
    await expect(row.getByRole('button', { name: /Одговор од/ })).toHaveCount(0)
    await expect(page.getByTestId('service-newer')).toContainText('10.000')
    await shot(page, `newer-${width}`)
    await page.getByTestId('service-newer').getByRole('button').click()
    await yes()
    await expect(page.getByTestId('service-newer')).toHaveCount(0)
    expect(sent.at(-1)).toMatchObject({ body: { version: 2 } })
    await fits(page, width)
  })
}
