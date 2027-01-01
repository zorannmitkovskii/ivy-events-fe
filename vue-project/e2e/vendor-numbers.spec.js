/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** The numbers a vendor decides by, and who decided what (VD-61, VD-63, VD-64, VD-65). */

const ME = { vendorId: 'v-1', slug: 'eho', name: 'Студио Ехо', type: 'PHOTOGRAPHY', capabilities: ['CALENDAR', 'GALLERY'], approvalStatus: 'APPROVED' }
const ALL = ['overview', 'inquiries', 'quotes', 'calendar', 'profile', 'settings', 'team', 'bookings', 'work', 'finance-export'].map((one) => `vendor:${one}`)
const day = (ahead) => new Date(Date.now() + ahead * 86400000).toISOString().slice(0, 10)
const HOME = {
  vendor: { approvalStatus: 'APPROVED' }, kpis: { newInquiries: 2, awaitingReply: 1, upcomingEngagements: 0, micrositePublished: true },
  activities: [], upcoming: [], readiness: { percent: 100, items: [] },
}
const BOOKED = { bookingId: 'b-1', title: 'Свадба Ана и Иван', startsAt: `${day(0)}T14:00:00Z`, endsAt: `${day(0)}T21:00:00Z` }
const NONE = { requests: 0, offered: 0, agreed: 0, percent: null }

async function open(page, path, { roles = ['VENDOR'], privileges = ALL, width = 1280, requests = 10, work = null } = {}) {
  const asked = []
  await page.setViewportSize({ width, height: 900 })
  await signIn(page, { userId: '33333333-3333-3333-3333-333333333333', eventId: 'none', roles, email: 'ana@example.com' })
  await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
  await page.route('**/v1/api/**', (route) => {
    const url = new URL(route.request().url())
    const at = url.pathname.replace('/v1/api', '')
    asked.push(at + url.search)
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
    const ok = (data) => json({ success: true, data })
    if (at === '/vendor-portal/me') return json(ME)
    if (at === '/me/privileges') return ok([{ type: 'VENDOR', owner: roles.includes('VENDOR'), privileges }])
    if (at === '/vendor-portal/bookings' || at === '/vendor-portal/tags') return json([])
    if (at === '/vendor-portal/home') return ok(HOME)
    if (at === '/vendor-portal/priorities') {
      const on = url.searchParams.get('day')
      return ok({
        day: on, jobs: on === day(0) ? [{ ...BOOKED, confirmed: true }] : [],
        week: [0, 1, 2, 3, 4, 5, 6].map((i) => ({ day: new Date(Date.parse(on) + i * 86400000).toISOString().slice(0, 10), confirmed: i === 0 && on === day(0) ? 1 : 0, held: i === 2 ? 1 : 0 })),
        due: [{ bookingId: 'b-1', inquiryId: 'i-1', title: 'Свадба Ана и Иван', dueDate: day(-2), amount: 15000, currency: 'MKD', late: true }],
      })
    }
    if (at === '/vendor-portal/insights') return ok({ profileViews: 40, inquiries: requests, bySource: {}, byWorkflow: {}, confirmedBookings: 3, medianResponseMinutes: null })
    if (at === '/vendor-portal/insights/path') {
      const all = requests ? { source: null, requests, offered: 5, agreed: 3, percent: 30 } : { source: null, ...NONE }
      return ok({ all, bySource: [{ ...all, source: 'IVY' }, { source: 'PHONE', ...NONE }], firstAnswerMinutes: requests ? 180 : null, byHand: requests ? 2 : 0 })
    }
    if (at === '/vendor-portal/insights/reach') {
      return ok({ from: url.searchParams.get('from'), to: url.searchParams.get('to'), measuredSince: `${day(0)}T09:00:00Z`, listed: true, directoryOpen: false, lines: [
        { from: 'DIRECTORY', views: 12, forms: 4, requests: 3, agreed: 1 }, { from: 'DIRECT', views: 0, forms: 0, requests: 0, agreed: 0 },
        { from: 'AGENCY', views: null, forms: null, requests: 2, agreed: 1 }, { from: null, views: null, forms: null, requests: 5, agreed: 0 }] })
    }
    if (at === '/vendor-portal/insights/capacity') return ok([{ resourceId: 'r-1', name: 'Марко Илиев', available: 2400, confirmed: 1200, held: 180, percent: 50, jobs: [{ ...BOOKED, held: false }] }])
    if (at === '/vendor-portal/insights/results') {
      return ok({
        months: [{ month: '2027-06', currency: 'MKD', agreed: 60000, received: 20000, open: 0 }, { month: '2027-06', currency: 'EUR', agreed: 300, received: 0, open: 300 }],
        lines: [{ what: 'AGREED', day: '2027-06-12', currency: 'MKD', amount: 60000, bookingId: 'b-1', title: 'Свадба Ана и Иван' }, { what: 'RECEIVED', day: '2027-06-01', currency: 'MKD', amount: 20000, bookingId: 'b-1', title: 'Свадба Ана и Иван' }, { what: 'AGREED', day: '2027-06-20', currency: 'EUR', amount: 300, bookingId: 'b-2', title: 'Роденден' }],
      })
    }
    if (at === '/vendor-portal/history') {
      return ok({
        more: false, entries: [
          { id: 'h-3', at: '2027-06-03T10:00:00Z', action: 'VENDOR_BOOKING_CANCELLED', kind: 'TERM', side: 'CLIENT', who: null, inquiryId: 'i-1', bookingId: 'b-1', about: 'Ана Петрова', facts: {} },
          { id: 'h-2', at: '2027-06-02T10:00:00Z', action: 'VENDOR_QUOTE_SENT', kind: 'OFFER', side: 'TEAM', who: 'Марко Илиев', inquiryId: 'i-1', bookingId: null, about: 'Ана Петрова', facts: { version: 2 } },
          { id: 'h-1', at: '2027-06-01T10:00:00Z', action: 'VENDOR_INQUIRY_SENT', kind: 'REQUEST', side: 'CLIENT', who: null, inquiryId: 'i-1', bookingId: null, about: 'Ана Петрова', facts: {} },
        ],
      })
    }
    if (at === '/vendor-portal/my-work') return ok(work)
    if (at === '/vendor-portal/my-tasks') return ok([])
    return ok(null)
  })
  await page.goto(path)
  return asked
}

const shot = (page, name) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true })
const fits = async (page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1)

test('the home shows today, the days after it and what is to be collected; another day has its own work', async ({ page }) => {
  const asked = await open(page, '/mk/vendor/home')
  const box = page.getByTestId('day-priorities')
  await expect(box.getByTestId('day-jobs').getByRole('link')).toHaveAttribute('href', /vendor\/jobs\/b-1/)
  await expect(box.getByTestId('day-due').getByRole('link')).toHaveAttribute('href', /inquiry=i-1/)
  await shot(page, 'numbers-home')
  await box.getByRole('button').nth(1).click()
  await expect(box).toContainText('Тој ден нема работа')
  expect(asked.filter((one) => one.startsWith('/vendor-portal/priorities'))).toHaveLength(2)
})

test('who only goes to the jobs sees today first, and nothing about money', async ({ page }) => {
  const late = { bookingId: 'b-5', title: 'Вечерна прослава', startsAt: new Date(Date.now() - 3600000).toISOString(), endsAt: new Date(Date.now() + 3600000).toISOString(), place: 'Сала Арка', guests: 120, with: [], firm: true }
  await open(page, '/mk/vendor/work', { roles: ['VENDOR_MEMBER'], privileges: ['vendor:work'], width: 390, work: { linked: true, times: [], tasks: [late] } })
  await expect(page.getByTestId('my-task')).toContainText('Денес')
  await expect(page.getByTestId('work-free')).toHaveCount(0)
  await expect(page.locator('main')).not.toContainText('ден.')
  await fits(page)
})

for (const width of [1280, 390]) {
  test(`figures for a period: the path, the hours and the amounts with their rows (${width})`, async ({ page }) => {
    const asked = await open(page, '/mk/vendor/insights', { width })
    await expect(page.getByTestId('path-percent')).toHaveText('30%')
    await expect(page.getByTestId('request-path')).toContainText('2 потврдени термини внесени рачно')
    await expect(page.getByTestId('capacity')).toContainText('50%')
    await expect(page.getByTestId('capacity')).toContainText('20 од 40 ч.')
    const results = page.getByTestId('results')
    await results.getByRole('button', { name: /60/ }).first().click()
    await expect(results.getByTestId('results-rows').getByRole('listitem')).toHaveCount(1)
    await fits(page)
    await shot(page, `numbers-${width}`)
    await page.getByTestId('numbers-from').fill(day(-10))
    await expect.poll(() => asked.filter((one) => one.includes(`from=${day(-10)}`)).length).toBe(4)
  })
}

test('no requests is no data, not zero percent; without the right there are no amounts', async ({ page }) => {
  const asked = await open(page, '/mk/vendor/insights', { requests: 0, roles: ['VENDOR_MEMBER'], privileges: ['vendor:overview', 'vendor:inquiries'] })
  await expect(page.getByTestId('path-percent')).toHaveText('Нема податоци')
  await expect(page.getByTestId('results')).toHaveCount(0)
  await expect(page.getByTestId('capacity')).toHaveCount(0)
  expect(asked.some((one) => one.includes('/insights/results'))).toBe(false)
})

test('the owner follows one request to its cancelling; a member is told it is the owner\'s', async ({ page, browser }) => {
  const asked = await open(page, '/mk/vendor/history?inquiry=i-1', { width: 390 })
  await expect(page.getByTestId('history').getByRole('listitem')).toHaveCount(3)
  await expect(page.getByTestId('history')).toContainText('верзија 2')
  await expect(page.getByTestId('history')).toContainText('Марко Илиев')
  expect(asked.some((one) => one.includes('inquiryId=i-1'))).toBe(true)
  await fits(page)
  await shot(page, 'numbers-history')
  const other = await browser.newPage()
  const seen = await open(other, '/mk/vendor/history', { roles: ['VENDOR_MEMBER'] })
  await expect(other.getByText('Историјата ја гледа само сопственикот')).toBeVisible()
  expect(seen.some((one) => one.startsWith('/vendor-portal/history'))).toBe(false)
  await other.close()
})

for (const width of [1280, 390]) {
  test(`what the public profile brings, not measured is not zero (VD-75, ${width})`, async ({ page }) => {
    await open(page, '/mk/vendor/insights', { width })
    const box = page.getByTestId('profile-reach')
    await expect(box.getByRole('row', { name: /Директен линк/ })).toContainText('0')
    await expect(box.getByRole('row', { name: /Агенција/ })).toContainText('недостапно')
    await expect(box.getByTestId('reach-hidden')).toContainText('Именикот моментално не е отворен')
    await expect(box).toContainText('Порано нема податоци')
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1)
    if (process.env.SHOTS) await box.screenshot({ path: `${process.env.SHOTS}/reach-${width}.png` })
  })
}
