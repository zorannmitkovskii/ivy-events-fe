import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/**
 * From an offer to a confirmed booking, in a browser: the couple decides on
 * the "vendors" page, the vendor answers in the inbox. The stub keeps state,
 * so what the page shows after an action is what the server would then say.
 */

const USER = '11111111-1111-1111-1111-111111111111'
const EVENT = 'aaaaaaaa-0000-0000-0000-000000000001'
const INQUIRY = 'bbbbbbbb-0000-0000-0000-000000000001'
const EVENT_ROW = { id: EVENT, name: 'Ана и Марко', categoryType: 'WEDDING', status: 'ACTIVE', organizerId: USER }

const QUOTE = {
  id: 'q-1', version: 1, status: 'SENT', title: 'Цел ден', note: null, subtotal: 30000, total: 30000,
  depositAmount: 9000, currency: 'MKD', expiresAt: '2027-02-01T20:00:00Z',
  items: [{ id: 'l-1', description: 'Фотографија', quantity: 1, unitPrice: 30000, lineTotal: 30000, optionalAddOn: false }],
}

async function stub(page, state) {
  const calls = []
  // Answered already, so the consent banner does not sit over the buttons.
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route('**/v1/api/**', (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace('/v1/api', '')
    const method = request.method()
    const answer = (data, status = 200) => route.fulfill({
      status, contentType: 'application/json', body: JSON.stringify({ success: status < 400, message: null, data }),
    })
    const bare = (data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) })
    if (method !== 'GET') calls.push({ method, path, body: request.postDataJSON?.() ?? null })

    if (path === '/quotes/compare') {
      return answer(state.quote?.status === 'SENT' ? [{ quoteId: 'q-1', vendorName: 'Студио Светлина', version: 1, total: 30000, comparableTotal: 30000, optionalTotal: 0, depositAmount: 9000, currency: 'MKD', included: ['Фотографија'], optional: [] }] : [])
    }
    if (path === '/inquiries/deals') {
      return answer([{ inquiryId: INQUIRY, eventId: EVENT, vendorName: 'Студио Светлина', inquiryStatus: 'QUOTED', askedAt: '2026-12-01T10:00:00Z', quote: state.quote, booking: state.booking }])
    }
    if (path === '/quotes/q-1/accept') {
      state.quote = { ...state.quote, status: 'ACCEPTED' }
      state.booking = { id: 'b-1', eventId: EVENT, title: 'Цел ден', startsAt: '2027-06-12T14:00:00Z', endsAt: '2027-06-12T22:00:00Z', stage: 'DEPOSIT_REQUIRED', clientConfirmedAt: '2026-12-21T10:00:00Z', vendorConfirmedAt: null }
      return answer(state.quote)
    }
    if (path === `/inquiries/${INQUIRY}/quotes` && method === 'POST') {
      state.quote = { ...QUOTE, ...request.postDataJSON(), items: QUOTE.items }
      return answer(state.quote)
    }
    if (path === `/inquiries/${INQUIRY}/quotes`) return answer(state.quote ? [state.quote] : [])
    if (path === '/vendor-portal/quotes/preview') return answer({ subtotal: 30000, tax: 0, total: 30000 })
    if (path === `/inquiries/${INQUIRY}/booking`) return answer(state.booking)
    if (path === '/bookings/b-1/confirm/vendor') {
      state.booking = { ...state.booking, stage: 'CONFIRMED', vendorConfirmedAt: '2026-12-21T11:00:00Z' }
      return answer(state.booking)
    }
    if (path === '/bookings/b-1/schedule') return answer(method === 'POST' ? [{ id: 'p-1', kind: 'DEPOSIT', label: 'Deposit', dueDate: '2027-01-05', amountDue: 9000, amountPaid: 0 }, { id: 'p-2', kind: 'BALANCE', label: 'Balance', dueDate: '2027-06-05', amountDue: 21000, amountPaid: 0 }] : [])
    if (path === '/vendor-portal/inbox') return answer([{ id: INQUIRY, requesterName: 'Ана', email: 'ana@ivy.test', source: 'IVY', status: 'QUOTED', workflowStatus: 'NEW', eventDate: '2027-06-12', message: 'Дали сте слободни?', createdAt: '2026-12-01T10:00:00Z' }])
    if (path === '/vendor-portal/inbox/metrics') return answer({ byWorkflow: { NEW: 1 }, medianMinutes: null })
    if (path === '/me/notifications') return answer({ unread: 1, items: state.vendor ? [] : [{ id: 'n-1', template: 'QUOTE_RECEIVED', params: { vendorName: 'Студио Светлина', title: 'Цел ден' }, read: false, createdAt: '2026-12-21T10:00:00Z' }] })
    if (path === '/me/privileges') return answer(state.vendor ? [{ type: 'VENDOR', owner: true, privileges: ['vendor:inbox', 'vendor:quotes', 'vendor:bookings'] }] : [])
    if (path === `/events/${EVENT}`) return bare(EVENT_ROW)
    if (path.startsWith('/events') && path.split('/').length === 2) return bare([EVENT_ROW])
    return answer([])
  })
  return calls
}

const noSidewaysScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

for (const [name, viewport] of [['desktop', { width: 1280, height: 850 }], ['phone', { width: 390, height: 844 }]]) {
  test(`the couple accepts an offer and sees the date held (${name})`, async ({ page }, info) => {
    await page.setViewportSize(viewport)
    await signIn(page, { userId: USER, eventId: EVENT })
    const calls = await stub(page, { quote: QUOTE, booking: null })
    await page.goto('/mk/dashboard/events/quotes')
    await page.getByTestId('accept-q-1').click()
    await page.screenshot({ path: info.outputPath('ask.png') })
    await page.getByRole('alertdialog').or(page.getByRole('dialog')).getByRole('button', { name: 'Прифати ја цената' }).click()
    await expect(page.getByTestId('booking-stage')).toHaveText('Чека потврда')
    await expect(page.locator('[role=dialog], [role=alertdialog]')).toHaveCount(0)
    await expect(page.getByTestId('accept-q-1')).toHaveCount(0)
    expect(calls.map((call) => call.path)).toContain('/quotes/q-1/accept')
    expect(await noSidewaysScroll(page)).toBeLessThanOrEqual(0)
    await page.screenshot({ path: info.outputPath('booked.png'), fullPage: true })
  })

  test(`the vendor writes a quote (${name})`, async ({ page }, info) => {
    await page.setViewportSize(viewport)
    await signIn(page, { userId: USER, eventId: '', roles: ['VENDOR'] })
    const calls = await stub(page, { vendor: true, quote: null, booking: null })
    await page.goto('/mk/vendor/inbox')
    await page.getByTestId('write-quote').click()
    await page.getByTestId('quote-name').fill('Цел ден')
    await page.getByTestId('item-description-0').fill('Фотографија')
    await page.getByTestId('item-price-0').fill('30000')
    await page.screenshot({ path: info.outputPath('editor.png'), fullPage: true })
    await page.getByTestId('preview-quote').click()
    await expect(page.getByTestId('offer-total')).toContainText('30.000')
    await page.screenshot({ path: info.outputPath('preview.png'), fullPage: true })
    await page.getByTestId('send-quote').click()
    await expect(page.getByTestId('vendor-quote-panel')).toContainText('Понуда чека одлука')
    expect(calls.find((call) => call.path.endsWith('/quotes')).body.items[0].unitPrice).toBe(30000)
    expect(await noSidewaysScroll(page)).toBeLessThanOrEqual(0)
  })
}

test('the vendor confirms the held date and gets a payment plan', async ({ page }, info) => {
  await signIn(page, { userId: USER, eventId: '', roles: ['VENDOR'] })
  await stub(page, {
    vendor: true,
    quote: { ...QUOTE, status: 'ACCEPTED' },
    booking: { id: 'b-1', title: 'Цел ден', startsAt: '2027-06-12T14:00:00Z', status: 'HELD', stage: 'DEPOSIT_REQUIRED', clientConfirmedAt: '2026-12-21T10:00:00Z', vendorConfirmedAt: null },
  })
  await page.goto('/mk/vendor/inbox')
  await page.getByTestId('confirm-booking').click()
  await page.getByRole('alertdialog').or(page.getByRole('dialog')).getByRole('button', { name: 'Потврди го датумот' }).click()
  await expect(page.getByTestId('booking-stage')).toHaveText('Потврдено')
  await page.getByTestId('build-plan').click()
  await expect(page.getByTestId('payment-plan')).toContainText('Аванс')
  await page.screenshot({ path: info.outputPath('plan.png'), fullPage: true })
})

test('the bell tells the couple about a new offer and leads to it', async ({ page }) => {
  await signIn(page, { userId: USER, eventId: EVENT })
  await stub(page, { quote: QUOTE, booking: null })
  await page.goto('/mk/dashboard/events/tasks')
  await page.getByRole('button', { name: 'Известувања' }).click()
  await page.getByTestId('vendor-notice').click()
  await expect(page).toHaveURL(/events\/quotes/)
  await expect(page.getByTestId('accept-q-1')).toBeVisible()
})

for (const [name, viewport] of [['desktop', { width: 1280, height: 850 }], ['phone', { width: 390, height: 844 }]]) {
  test(`a client without an account answers on the link (${name})`, async ({ page }, info) => {
    await page.setViewportSize(viewport)
    await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
    const view = { vendorName: 'Студио Светлина', clientName: 'Ана', versions: [{ ...QUOTE, travelAmount: 500, total: 30500, terms: 'Авансот не се враќа.', startsAt: '2027-06-12T14:00:00Z', endsAt: '2027-06-13T00:00:00Z' }], booking: null, dateChanges: [] }
    let asked = null
    await page.route('**/v1/api/**', (route) => {
      const request = route.request()
      const path = new URL(request.url()).pathname.replace('/v1/api', '')
      const answer = (data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data }) })
      if (path === '/public/offers/tajna') return answer(view)
      if (path === '/public/offers/tajna/correction') {
        asked = request.postDataJSON()
        return answer({ ...view, versions: [{ ...view.versions[0], status: 'CORRECTION', decisionNote: asked.note }] })
      }
      return answer([])
    })
    await page.goto('/mk/offer/tajna')
    await expect(page.getByTestId('offer-total')).toContainText('30.500')
    await page.screenshot({ path: info.outputPath('offer.png'), fullPage: true })
    await page.getByTestId('correct-q-1').click()
    await page.getByLabel('Што да се смени?').fill('Без превоз, молам.')
    await page.screenshot({ path: info.outputPath('correct.png') })
    await page.getByTestId('answer-confirm').click()
    await expect(page.getByTestId('offer-status')).toHaveText('Побарана измена')
    expect(asked).toEqual({ quoteId: 'q-1', note: 'Без превоз, молам.' })
    expect(await noSidewaysScroll(page)).toBeLessThanOrEqual(0)
  })
}
