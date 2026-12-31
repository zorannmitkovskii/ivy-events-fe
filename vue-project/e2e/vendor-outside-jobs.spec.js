/* global process, Buffer */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** Work agreed outside Ivy, apart from a private block, and its contract (VD-43, VD-44). */

const VENDOR = '33333333-3333-3333-3333-333333333333'
const PRIVILEGES = [{ type: 'VENDOR', owner: true, privileges: ['vendor:overview', 'vendor:inquiries', 'vendor:calendar', 'vendor:portfolio', 'vendor:packages', 'vendor:profile', 'vendor:settings', 'vendor:team', 'vendor:quotes', 'vendor:bookings'] }]
const ME = { vendorId: 'v-1', slug: 'foto', name: 'Фото Дрим', type: 'PHOTOGRAPHY', capabilities: ['CALENDAR'], approvalStatus: 'APPROVED' }
const at18 = new Date(); at18.setHours(18, 0, 0, 0)
const JOB = { id: 'b-1', startsAt: at18.toISOString(), endsAt: new Date(at18.getTime() + 4 * 3600000).toISOString(), status: 'CONFIRMED', title: 'Ана', eventId: null, agreed: false, inquiryId: null, outsideSource: 'PHONE', clientId: 'c-1' }
const paper = (more) => ({ id: 'k-1', parentId: null, title: 'Договор', status: 'DRAFT', ownerOnly: false, quoteVersion: null, fileName: null, signedName: null, signedOn: null, proofNote: null, endedNote: null, createdAt: at18.toISOString(), mayDownload: true, history: [], ...more })

async function open(page, bookings) {
  const sent = []
  const state = { bookings, papers: [] }
  await signIn(page, { userId: VENDOR, roles: ['VENDOR'] })
  await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
  await page.route('**/v1/api/**', async (route) => {
    const request = route.request()
    const at = new URL(request.url()).pathname.replace('/v1/api', '')
    const wrapped = (data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, message: null, data }) })
    const bare = (data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) })
    const write = request.method() !== 'GET'
    const json = write && !(request.headers()['content-type'] ?? '').includes('multipart') ? request.postDataJSON() : null
    if (write) sent.push({ at, body: json })
    if (at === '/vendor-portal/me') return bare(ME)
    if (at === '/me/privileges') return wrapped(PRIVILEGES)
    if (at === '/vendor-portal/bookings') return bare(state.bookings)
    if (['/vendor-portal/calendar', '/vendor-portal/plans', '/vendor-portal/plans/choices'].includes(at)) return wrapped([])
    if (at === '/vendor-portal/clients') return wrapped([{ id: 'c-9', name: 'Стар Клиент', kind: 'PERSON', phone: '070 999 999', email: null, open: 0, booked: 1 }])
    if (at === '/vendor-portal/outside-jobs') {
      if (!json.separate && !json.clientId) return wrapped({ booking: null, known: [{ clientId: 'c-1', inquiryId: null, name: 'Ана П.', phone: '070 111 222', email: null, inquiries: 1 }] })
      state.bookings = [JOB]
      return wrapped({ booking: JOB, known: [] })
    }
    if (at.endsWith('/papers')) {
      if (write) state.papers = [paper({ title: json.title })]
      return wrapped(state.papers)
    }
    if (at.startsWith('/vendor-contracts/k-1')) {
      const what = at.split('/').at(-1)
      if (what === 'file') state.papers = [paper({ fileName: 'dogovor.pdf' })]
      if (what === 'send') state.papers = [paper({ fileName: 'dogovor.pdf', status: 'SENT' })]
      if (what === 'sign') state.papers = [paper({ fileName: 'dogovor.pdf', status: 'SIGNED', signedName: 'potpisan.pdf', signedOn: '2026-01-05', history: [{ at: JOB.startsAt, side: 'VENDOR', what: 'SIGNED' }] })]
      return wrapped(state.papers)
    }
    return wrapped(null)
  })
  await page.goto('/mk/vendor/calendar')
  await page.locator(`[aria-current="date"], .is-today, .day--today`).first().click()
  return sent
}

test('a phoned job is written with its client, and the same contact is asked about', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const sent = await open(page, [])
  await page.getByTestId('outside-open').click()
  await page.getByTestId('outside-name').fill('Ана')
  await page.getByTestId('outside-phone').fill('070111222')
  await page.getByTestId('outside-amount').fill('20000')
  await page.getByTestId('outside-save').click()
  await expect(page.getByText('Ана П.')).toBeVisible()
  if (process.env.SHOTS) await page.getByTestId('outside-form').screenshot({ path: `${process.env.SHOTS}/o1.png` })
  await page.getByTestId('entry-same').click()
  await expect(page.getByTestId('outside-form')).toHaveCount(0)
  await expect(page.getByTestId('outside-mark')).toContainText('Надвор од Ivy')
  expect(sent.at(-1).body).toMatchObject({ source: 'PHONE', clientId: 'c-1', amount: 20000, currency: 'MKD', plan: null })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

test('a contract is signed only with a signed copy, and then only gets annexes', async ({ page }) => {
  const sent = await open(page, [JOB])
  await page.getByTestId('paper-new').click()
  await page.getByTestId('paper-title').fill('Договор')
  await page.getByTestId('paper-save').click()
  const file = { name: 'dogovor.pdf', mimeType: 'application/pdf', buffer: Buffer.from('x') }
  await page.getByTestId('paper-attach').setInputFiles(file)
  await page.getByTestId('paper-send').click()
  await page.getByTestId('paper-sign').click()
  await expect(page.getByTestId('paper-answer')).toBeDisabled()
  await page.getByTestId('paper-signed-file').setInputFiles(file)
  await page.getByTestId('paper-answer').click()
  await expect(page.getByTestId('paper-annex')).toBeVisible()
  await expect(page.getByTestId('paper-attach')).toHaveCount(0)
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/o2.png`, fullPage: true })
  expect(sent.map((one) => one.at)).toEqual(['/vendor-portal/bookings/b-1/papers', '/vendor-contracts/k-1/file', '/vendor-contracts/k-1/send', '/vendor-contracts/k-1/sign'].map((at) => at.replace('/vendor-portal/bookings', '/bookings')))
})
