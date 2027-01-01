/* global process, Buffer */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** An event's money: the price, instalments, what came and went, costs, invoices, the client's side and the report (AG-92 to AG-98, AG-120). */
const USER = '11111111-1111-1111-1111-111111111111'
const EVENT = '22222222-2222-2222-2222-222222222222'
const NOTHING = { cancelled: false, calledOff: 0, received: 0, returned: 0, paidOut: 0, cash: 0, clientDue: 0, clientLater: 0, vendorsDue: 0, vendorsLater: 0 }
const price = (version, state, total) => ({ version, services: total, feeKind: 'FIXED', percent: null, base: null, fee: 0, total, currency: 'MKD', note: null, state, createdAt: '2027-01-01T10:00:00Z',
  acceptedAt: state === 'ACCEPTED' ? '2027-01-02T10:00:00Z' : null, acceptedName: state === 'ACCEPTED' ? 'Мира' : null })
const INSTALMENTS = [
  { id: 'm-1', label: 'Аванс', dueDate: '2026-12-01', amount: 40000, paid: 40000, left: 0, currency: 'MKD', reference: null, state: 'PAID', overdue: false },
  { id: 'm-2', label: 'Втора рата', dueDate: '2026-12-20', amount: 30000, paid: 12000, left: 18000, currency: 'MKD', reference: null, state: 'PENDING', overdue: true },
  { id: 'm-3', label: 'Остаток', dueDate: '2027-06-01', amount: 30000, paid: 0, left: 30000, currency: 'MKD', reference: null, state: 'PENDING', overdue: false },
]
const OVERVIEW = { total: 100000, currency: 'MKD', received: 52000, returned: 0, left: 48000, due: 18000, later: 30000, waiting: null, instalments: INSTALMENTS }
const RECEIPT = { id: 'r-1', kind: 'RECEIVED', amount: 52000, currency: 'MKD', on: '2026-12-10', method: 'BANK', reference: 'IZV-1', repeated: false, originalId: null, reason: null,
  parts: [{ instalmentId: 'm-1', amount: 40000 }, { instalmentId: 'm-2', amount: 12000 }], unallocated: 0 }
const INVOICE = { id: 'd-1', kind: 'INVOICE', corrects: null, issuer: 'Бела ДООЕЛ', buyer: 'Мира', number: '1/27', amount: 100000, currency: 'MKD', issuedOn: '2026-12-01', dueOn: '2026-12-31', fileName: 'faktura.pdf', shared: true, clientId: 'c-1' }
const DESK = {
  prices: [price(2, 'PROPOSED', 110000), price(1, 'ACCEPTED', 100000)], client: { ...OVERVIEW, waiting: { version: 2, total: 110000, currency: 'MKD' } }, receipts: [RECEIPT],
  costs: { currency: 'MKD', papers: [{ id: 'p-1', title: 'Договор за сала' }], payouts: [{ id: 'o-1', amount: 30000, currency: 'MKD', paidOn: '2026-12-15', method: 'BANK', reference: 'N-1', repeated: false, parts: [{ costId: 'x-1', amount: 30000 }] }],
    items: [{ id: 'x-1', name: 'Сала', vendorName: 'Хотел Сон', responsible: 'Ана', agreed: 50000, paid: 30000, left: 20000, dueDate: '2026-12-28', overdue: true, clientPays: false, fromBooking: false, documentId: 'p-1', documentTitle: 'Договор за сала' },
      { id: 'x-2', name: 'Бенд', vendorName: 'Бенд', responsible: null, agreed: 25000, paid: 0, left: 25000, dueDate: '2027-06-01', overdue: false, clientPays: false, fromBooking: true, documentId: null, documentTitle: null }] },
  figures: [{ ...NOTHING, eventId: EVENT, event: 'Свадба', date: '2027-06-12', currency: 'MKD', sold: 100000, cost: 75000, margin: 25000, percent: 25, received: 52000, paidOut: 30000, cash: 22000, clientDue: 18000, clientLater: 30000, vendorsDue: 20000, vendorsLater: 25000 }],
  documents: [INVOICE], clients: [{ id: 'c-1', name: 'Мира' }],
}
const EMPTY = { prices: [], client: { ...OVERVIEW, total: null, currency: null, received: 0, left: null, due: 0, later: 0, instalments: [] }, receipts: [], costs: { currency: null, items: [], payouts: [], papers: [] }, figures: [], documents: [], clients: [] }

async function prepare(page, width, answer, roles = ['AGENCY', 'USER'], eventId = EVENT) {
  await page.setViewportSize({ width, height: 900 })
  await page.route('**/v1/api/**', async (route) => {
    const request = route.request()
    const own = answer(new URL(request.url()).pathname.replace('/v1/api', ''), request.method(), request)
    if (own?.refused) return route.fulfill({ status: 422, contentType: 'application/json', body: JSON.stringify({ success: false, message: 'x', data: { status: 422, errorCode: 'BR_VALIDATION_FAILED', detail: 'x', validationErrors: own.refused } }) })
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: own ?? null }) })
  })
  await page.addInitScript(() => {
    localStorage.setItem('cookie_consent', 'declined')
    localStorage.setItem('cookie_consent_version', '2')
  })
  await signIn(page, { userId: USER, eventId, lang: 'mk', roles })
}
const fits = async (page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
const shot = (page, name) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true })

for (const width of [360, 1280]) {
  test(`the agency reads and records the money of an event (${width})`, async ({ page }) => {
    const sent = {}
    await prepare(page, width, (path, method, request) => {
      if (!path.startsWith(`/events/${EVENT}/finance`)) return null
      const what = path.split('/finance')[1]
      if (method === 'GET') return DESK
      if (what === '/receipts') {
        sent.receipts = [...(sent.receipts ?? []), request.postDataJSON()]
        return request.postDataJSON().confirmed ? DESK : { refused: { reference: 'repeated' } }
      }
      sent[what] = what === '/documents' ? request.postData() : request.postDataJSON()
      return DESK
    })
    await page.goto(`/mk/dashboard/events/finance?eventId=${EVENT}`)
    await expect(page.getByTestId('figure-margin')).toContainText('25%')
    await expect(page.getByTestId('figure-cash')).toContainText('22.000')
    await expect(page.getByTestId('instalment').nth(1)).toContainText('Доцни')
    await expect(page.getByTestId('price-row')).toHaveCount(2)
    await fits(page)
    await shot(page, `finance-${width}`)

    await page.getByTestId('price-who').fill('Мира')
    await page.getByTestId('price-accept').click()
    await page.getByRole('button', { name: 'Потврди', exact: true }).click()
    await expect.poll(() => sent['/price/2/accept']).toEqual({ name: 'Мира' })

    await page.getByTestId('receipt-new').click()
    await page.getByTestId('money-amount').fill('20000')
    await expect(page.getByTestId('money-part').first()).toHaveValue('18000')
    await expect(page.getByTestId('money-part').nth(1)).toHaveValue('2000')
    await page.getByTestId('money-reference').fill('IZV-1')
    await shot(page, `finance-receipt-${width}`)
    await page.getByTestId('money-save').click()
    await expect(page.getByTestId('money-form').getByRole('alert')).toContainText('Веќе има уплата со оваа референца')
    await page.getByTestId('money-confirmed').check()
    await page.getByTestId('money-save').click()
    await expect(page.getByTestId('money-form')).toHaveCount(0)
    expect(sent.receipts[1].id).toBe(sent.receipts[0].id)
    expect(sent.receipts[1].parts).toEqual([{ instalmentId: 'm-2', amount: 18000 }, { instalmentId: 'm-3', amount: 2000 }])

    await page.getByTestId('receipt-return').click()
    await page.getByTestId('money-amount').fill('5000')
    await page.getByTestId('money-save').click()
    await expect(page.getByTestId('money-form').getByRole('alert')).toContainText('Внесете причина')
    await page.getByTestId('money-reason').fill('Помалку гости')
    await page.getByTestId('money-save').click()
    await expect.poll(() => sent['/receipts/r-1/returns']?.amount).toBe(5000)

    await page.getByTestId('payout-new').click()
    await page.getByTestId('money-amount').fill('50000')
    await page.getByTestId('money-save').click()
    await expect(page.getByTestId('money-form').getByRole('alert')).toContainText('целиот износ')
    await page.getByTestId('money-amount').fill('30000')
    await page.getByTestId('money-save').click()
    await expect.poll(() => sent['/payouts']?.parts).toEqual([{ costId: 'x-1', amount: 20000 }, { costId: 'x-2', amount: 10000 }])

    await page.getByTestId('cost-direct').nth(1).check()
    await expect.poll(() => sent['/costs/x-2']).toEqual({ clientPays: true, documentId: null })

    await page.getByTestId('plan-edit').click()
    await page.getByTestId('plan-amount').nth(2).fill('20000')
    await expect(page.getByTestId('plan-rest')).toContainText('Недостасуваат 10.000')
    await page.getByTestId('plan-add').click()
    await expect(page.getByTestId('plan-rest')).toContainText('се совпаѓа')
    await page.getByTestId('plan-line').last().locator('input[type=date]').fill('2027-06-10')
    await shot(page, `finance-plan-${width}`)
    await page.getByTestId('plan-save').click()
    await expect.poll(() => sent['/plan']?.lines.map((one) => one.amount)).toEqual([40000, 30000, 20000, 10000])

    await page.getByTestId('invoice-new').click()
    await page.getByTestId('invoice-kind').selectOption('CORRECTION')
    await page.getByTestId('invoice-number').fill('2/27')
    await page.getByTestId('invoice-amount').fill('-5000')
    await page.getByTestId('invoice-file').setInputFiles({ name: 'k.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1') })
    await shot(page, `finance-invoice-${width}`)
    await page.getByTestId('invoice-save').click()
    await expect.poll(() => sent['/documents'] ?? '').toContain('-5000')
    expect(sent['/documents']).toContain('d-1')
    await page.getByTestId('invoice-share').click()
    await expect.poll(() => sent['/documents/d-1/shared']).toEqual({ shared: false })
  })

  test(`the client sees what is left and accepts the new price (${width})`, async ({ page }) => {
    let accepted = false
    const space = () => ({ id: 's-1', title: 'Свадба на Мира', date: '2027-06-12', cancelled: false, level: 'DECIDE', until: null, organizer: 'Ана',
      agency: { name: 'Бела', phone: null, email: null }, tasks: [], documents: [], offers: [],
      payments: { overview: accepted ? OVERVIEW : DESK.client, invoices: [INVOICE] } })
    await prepare(page, width, (path, method) => {
      if (path === '/client-spaces/s-1/price/2/accept' && method === 'POST') accepted = true
      if (path.startsWith('/client-spaces/s-1/messages') || path.startsWith('/client-spaces/s-1/talks')) return []
      if (path.startsWith('/client-spaces/s-1')) return space()
      return path === '/client-spaces' ? [{ id: 's-1', title: 'Свадба на Мира', agency: 'Бела' }] : null
    }, ['USER'])
    await page.goto('/mk/shared/s-1')
    await expect(page.getByTestId('space-left')).toContainText('48.000')
    await expect(page.getByTestId('space-invoice')).toContainText('1/27')
    await fits(page)
    await shot(page, `finance-client-${width}`)
    await page.getByTestId('price-accept').click()
    await page.locator('[role=alertdialog], .ivy-overlay, dialog').getByRole('button', { name: 'Прифати ја цената' }).last().click()
    await expect(page.getByTestId('space-price')).toHaveCount(0)
  })

  test(`the report keeps currencies apart and leads to the event (${width})`, async ({ page }) => {
    const MKD = DESK.figures[0]
    const EUR = { ...NOTHING, eventId: 'e-2', event: 'Вонземска', date: '2027-08-01', currency: 'EUR', sold: 0, cost: 30.5, margin: -30.5, percent: null }
    let asked
    await prepare(page, width, (path, method, request) => {
      if (path !== '/analytics/agency/reports/finance') return null
      asked = new URL(request.url()).searchParams.get('currency')
      const lines = [MKD, EUR].filter((one) => !asked || one.currency === asked)
      return { currencies: ['EUR', 'MKD'], lines, totals: lines.map((one) => ({ ...one, eventId: null, event: null, date: null })) }
    }, ['AGENCY', 'USER'], 'none')
    await page.goto('/mk/agency/reports/finance')
    await expect(page.getByTestId('figures-MKD')).toContainText('25%')
    await expect(page.getByTestId('figures-EUR')).toContainText(/30[.,]50/)
    await fits(page)
    await shot(page, `finance-report-${width}`)
    await page.getByTestId('figures-choice').selectOption('MKD')
    await expect(page.getByTestId('figures-EUR')).toHaveCount(0)
    expect(asked).toBe('MKD')
  })
}

test('with nothing entered each part says what comes first', async ({ page }) => {
  let sent
  await prepare(page, 360, (path, method, request) => {
    if (path.endsWith('/finance/price')) { sent = request.postDataJSON(); return EMPTY }
    return path.endsWith('/finance') ? EMPTY : null
  })
  await page.goto(`/mk/dashboard/events/finance?eventId=${EVENT}`)
  await expect(page.getByTestId('finance-plan')).toContainText('Прво клиентот треба да ја прифати цената')
  await page.getByTestId('price-new').click()
  await page.getByTestId('price-services').fill('80000')
  await page.getByTestId('price-kind').selectOption('PERCENT')
  await page.getByTestId('price-percent').fill('10')
  await expect(page.getByTestId('price-total')).toContainText('88.000')
  await page.getByTestId('price-save').click()
  await expect.poll(() => sent).toMatchObject({ services: 80000, feeKind: 'PERCENT', percent: 10, base: 80000, fee: null })
})
