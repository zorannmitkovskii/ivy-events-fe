/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** A business profile to another owner, or closed (VD-77). */
const ME = '33333333-3333-3333-3333-333333333333'
const MARKO = '44444444-4444-4444-4444-444444444444'
const PROFILE = { id: 'v-1', vendorId: 'v-1', name: 'Студио Ехо', type: 'PHOTOGRAPHY', city: 'Скопје', slug: 'eho', capabilities: [], approvalStatus: 'APPROVED' }
const SURVEY = { openRequests: 2, jobs: 3, held: 1, agencyServices: 0, contracts: 1, deliveries: 0, owed: [{ currency: 'MKD', amount: 24000 }], late: [], paidServices: 1, isPublic: true, open: true }
const OFFER = { id: 't-1', vendor: 'Студио Ехо', from: 'Ана Петрова', to: 'Марко Илиев', expiresAt: '2027-01-15T10:00:00Z', mine: false }
const json = (route, data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) })

async function open(page, roles, path, answers) {
  const sent = []
  await signIn(page, { userId: ME, eventId: 'none', roles, email: 'v@example.com' })
  await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
  await page.route('**/v1/api/**', (route) => {
    const request = route.request()
    const at = new URL(request.url()).pathname.replace('/v1/api', '')
    if (request.method() === 'POST' && /transfer|closing/.test(at)) sent.push([at, request.postDataJSON()])
    const key = `${request.method()} ${at}`
    if (key in answers) return json(route, { success: true, data: answers[key] })
    if (at === '/vendor-portal/me') return json(route, PROFILE)
    if (at === '/me/privileges') return json(route, { success: true, data: [{ type: 'VENDOR', owner: roles.includes('VENDOR'), privileges: ['vendor:overview'] }] })
    return json(route, { success: true, data: null })
  })
  await page.goto(path)
  return sent
}

test('the owner offers the profile to a member, and asks for closing with what is still open in view', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const sent = await open(page, ['VENDOR', 'VENDOR_MEMBER'], '/mk/vendor/team', {
    'GET /vendor-portal/users': [{ id: ME, firstName: 'Ана' }, { id: MARKO, firstName: 'Марко', lastName: 'Илиев', email: 'm@example.com' }],
    'GET /vendor-portal/invites': [],
    'POST /vendor-portal/transfer': OFFER,
    'GET /vendor-portal/closing': { survey: SURVEY, request: null },
    'POST /vendor-portal/closing': { survey: SURVEY, request: { id: 'c-1', status: 'OPEN', needsReview: true, createdAt: '2027-01-01T10:00:00Z' } },
  })
  const transfer = page.getByTestId('vendor-transfer')
  await transfer.getByRole('combobox').selectOption(MARKO)
  await transfer.getByRole('button', { name: 'Понуди сопственост' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Понуди сопственост' }).click()
  await expect(transfer.getByText('Чека одговор од Марко Илиев')).toBeVisible()

  const closing = page.getByTestId('vendor-closing')
  await expect(closing.getByText('Потврдени термини што следат')).toBeVisible()
  await expect(closing.getByText(/24.000/)).toBeVisible()
  if (process.env.SHOTS) await closing.screenshot({ path: `${process.env.SHOTS}/vclose.png` })
  await closing.getByRole('button', { name: 'Побарај затворање' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Побарај затворање' }).click()
  await expect(closing.getByText('е на преглед')).toBeVisible()
  expect(sent).toEqual([['/vendor-portal/transfer', { to: MARKO }], ['/vendor-portal/closing', { reason: null }]])
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
})

test('only the member who was asked sees the offer, and may decline it', async ({ page }) => {
  const sent = await open(page, ['VENDOR_MEMBER'], '/mk/vendor', {
    'GET /vendor-portal/transfer': { ...OFFER, mine: true },
  })
  const offer = page.getByTestId('transfer-offer')
  await expect(offer.getByText('Ти се нуди сопственост на „Студио Ехо“')).toBeVisible()
  if (process.env.SHOTS) await offer.screenshot({ path: `${process.env.SHOTS}/voffer.png` })
  await offer.getByRole('button', { name: 'Одбиј' }).click()
  await expect(offer).toHaveCount(0)
  expect(sent.map(([at]) => at)).toEqual(['/vendor-portal/transfer/decline'])
})

test('an administrator closes it only after looking at what is open', async ({ page }) => {
  const sent = await open(page, ['ADMIN'], '/mk/admin/vendor-queue', {
    'GET /admin/vendor-closings': [{ id: 'c-1', vendor: 'Студио Ехо', reason: 'Престануваме', survey: SURVEY }],
    'POST /admin/vendor-closings/c-1/close': [],
  })
  const box = page.getByTestId('vendor-closings')
  const close = box.getByRole('button', { name: 'Затвори го профилот' })
  await expect(close).toBeDisabled()
  await box.getByLabel('Ги прегледав отворените обврски').check()
  await close.click()
  await page.getByRole('dialog').getByRole('button', { name: 'Затвори го профилот' }).click()
  await expect(box).toHaveCount(0)
  expect(sent).toEqual([['/admin/vendor-closings/c-1/close', { reviewed: true, note: null }]])
})
