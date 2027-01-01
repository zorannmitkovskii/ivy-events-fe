/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** A vendor's own books for one job (VD-57 to VD-60). */

const ME = { vendorId: 'v-1', slug: 'eho', name: 'Студио Ехо', type: 'PHOTOGRAPHY', capabilities: ['CALENDAR'], approvalStatus: 'APPROVED' }
const ALL = ['overview', 'inquiries', 'quotes', 'calendar', 'bookings', 'work'].map((one) => `vendor:${one}`)
const AT = '/vendor-portal/jobs/b-1/money'
const JOB = {
  bookingId: 'b-1', title: 'Свадба Ана и Иван', startsAt: '2027-06-12T14:00:00Z', endsAt: '2027-06-12T21:00:00Z', firm: true, cancelled: false, written: true, address: 'Сала Арка', contactName: null, contactPhone: null,
  arrivesAt: null, duties: null, schedule: null, guests: 120, services: [], with: [], files: [], agency: null, stamp: 's-1', mine: null, receipts: [], changes: [], cancelledBecause: null, manages: true,
}
const line = (id, label, amount, paid) => ({ id, label, dueDate: '2027-06-01', amount, paid, left: amount - paid, currency: 'MKD', reference: null, state: paid === amount ? 'PAID' : 'PENDING', overdue: false })
const BOOKS = {
  deal: { buyer: 'Мира', agreed: 30000, currency: 'MKD', fromOffer: true, cancelled: false, cancelledBecause: null, fee: null, terms: null },
  plan: [line('i-1', 'Аванс', 10000, 10000), line('i-2', 'Остаток', 20000, 0)],
  payments: [{ id: 'p-1', kind: 'RECEIVED', amount: 10000, currency: 'MKD', on: '2027-01-01', method: 'BANK', reference: 'REF-1', repeated: false, originalId: null, reason: null, by: 'Ана' }],
  costs: [{ id: 'c-1', kind: 'TRANSPORT', name: 'Комбе', amount: 12000, paid: 12000, currency: 'MKD' }],
  results: [{ currency: 'MKD', agreed: 30000, received: 10000, returned: 0, net: 10000, left: 20000, cost: 12000, difference: 18000, paidOut: 12000, cash: -2000 }],
  reported: 0, toReview: null, decision: null, documents: [],
}

async function open(page, { books = BOOKS, job = JOB, privileges = ALL, width = 1280, refuse = null } = {}) {
  const sent = []
  await page.setViewportSize({ width, height: 900 })
  await signIn(page, { userId: '33333333-3333-3333-3333-333333333333', eventId: 'none', roles: ['VENDOR_MEMBER'], email: 'ana@example.com' })
  await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
  await page.route('**/v1/api/**', (route) => {
    const asked = route.request()
    const at = new URL(asked.url()).pathname.replace('/v1/api', '')
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    const ok = (data) => json({ success: true, data })
    if (at.startsWith(AT)) {
      if (asked.method() !== 'GET') {
        let body = null
        try { body = asked.postDataJSON() } catch { /* a file */ }
        sent.push({ how: asked.method(), at: at.slice(AT.length), body })
        const why = refuse?.(body)
        if (why) return json({ success: false, errorCode: 'BR_VALIDATION_FAILED', message: 'Не може', validationErrors: why }, 422)
      } else sent.push({ how: 'GET', at: at.slice(AT.length) })
      return ok(books)
    }
    if (at === '/vendor-portal/me') return json(ME)
    if (at === '/me/privileges') return ok([{ type: 'VENDOR', owner: false, privileges }])
    if (at === '/vendor-portal/jobs/b-1') return ok(job)
    if (at === '/vendor-portal/jobs/b-1/delivery') return ok({ deliverBy: null, closedAt: null, versions: [], clientAnswers: true, owed: [] })
    if (at.startsWith('/vendor-portal/')) return ok([])
    return ok(null)
  })
  await page.goto('/mk/vendor/jobs/b-1')
  return sent
}
const shot = (page, name) => (process.env.SHOTS ? page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }) : null)

for (const width of [360, 1280]) {
  test(`the sums of one job are read as the server counted them (${width})`, async ({ page }) => {
    await open(page, { width })
    await expect(page.getByTestId('money-left')).toContainText('20.000')
    await expect(page.getByTestId('money-difference')).toContainText('18.000')
    await expect(page.getByTestId('money-cash')).toContainText('2.000')
    await expect(page.getByTestId('money-cancelled')).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await shot(page, `job-money-${width}`)
  })
}

test('a repeated reference is asked about once more before it is written', async ({ page }) => {
  const sent = await open(page, { refuse: (body) => (body.reference && !body.confirmed ? { reference: 'repeated' } : null) })
  await page.getByTestId('job-receive').click()
  const form = page.getByTestId('money-form')
  await form.getByTestId('money-amount').fill('5000')
  await form.getByTestId('money-reference').fill('REF-1')
  await page.getByTestId('money-save').click()
  await expect(form.getByRole('alert')).toBeVisible()
  await page.getByTestId('money-confirmed').check()
  await page.getByTestId('money-save').click()
  await expect(form).toHaveCount(0)
  const asked = sent.filter((one) => one.at === '/payments')
  expect(asked.map((one) => one.body.confirmed)).toEqual([false, true])
  expect(asked[0].body).toMatchObject({ amount: 5000, currency: 'MKD', method: 'BANK' })
  expect(asked[1].body.id).toBe(asked[0].body.id)
})

test('a cancelled job shows what is to be reviewed and a decision is not a refund', async ({ page }) => {
  const sent = await open(page, {
    width: 360,
    job: { ...JOB, firm: false, cancelled: true, cancelledBecause: 'Болест' },
    books: { ...BOOKS, deal: { ...BOOKS.deal, cancelled: true, cancelledBecause: 'Болест', fee: 3000, terms: 'Авансот не се враќа под 30 дена.' }, toReview: 7000 },
  })
  await expect(page.getByTestId('money-cancelled')).toContainText('7.000')
  await expect(page.getByTestId('money-cancelled')).toContainText('Авансот не се враќа')
  await page.getByTestId('decision-new').click()
  await expect(page.getByTestId('decision-amount')).toHaveValue('7000')
  await page.getByTestId('decision-note').fill('Според условите')
  await shot(page, 'job-money-cancelled')
  await page.getByTestId('decision-save').click()
  await expect(page.getByTestId('decision-note')).toHaveCount(0)
  expect(sent.filter((one) => one.how !== 'GET')).toEqual([{ how: 'PUT', at: '/decision', body: { giveBack: 7000, note: 'Според условите' } }])
})

test('a cost is written with what was already paid of it', async ({ page }) => {
  const sent = await open(page)
  await page.getByTestId('cost-new').click()
  await page.getByTestId('cost-name').fill('Асистент')
  await page.getByTestId('cost-amount').fill('8000')
  await page.getByTestId('cost-paid').fill('3000')
  await page.getByTestId('cost-save').click()
  await expect(page.getByTestId('cost-form')).toHaveCount(0)
  expect(sent.at(-1)).toMatchObject({ how: 'PUT', body: { kind: 'TRANSPORT', name: 'Асистент', amount: 8000, paid: 3000, currency: 'MKD' } })
})

test('a team member who may not see prices is shown none and asks for none', async ({ page }) => {
  const sent = await open(page, { privileges: ['vendor:calendar', 'vendor:work', 'vendor:bookings'] })
  await expect(page.getByTestId('job-card')).toBeVisible()
  await expect(page.getByTestId('job-money')).toHaveCount(0)
  expect(sent).toEqual([])
})
