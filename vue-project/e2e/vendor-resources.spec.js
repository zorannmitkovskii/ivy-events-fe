/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** People, halls and equipment on a vendor's jobs, and the numbers still to be settled (VD-38..41, VD-45). */

const VENDOR = '33333333-3333-3333-3333-333333333333'
const PRIVILEGES = [{ type: 'VENDOR', owner: true, privileges: ['vendor:overview', 'vendor:inquiries', 'vendor:calendar', 'vendor:portfolio', 'vendor:packages', 'vendor:profile', 'vendor:settings', 'vendor:team', 'vendor:quotes', 'vendor:bookings'] }]
const ME = { vendorId: 'v-1', slug: 'sala', name: 'Сала Дрим', type: 'VENUE', capabilities: ['CALENDAR'], approvalStatus: 'APPROVED' }
const space = { minGuests: null, maxGuests: 120, layouts: [{ name: 'Банкет', maxGuests: 100 }], shifts: [{ name: 'Вечера', from: '18:00', to: '01:00' }], prep: 60 }
const RESOURCES = [
  { id: 'p-1', kind: 'PERSON', name: 'Ана Петрова', parts: [], archived: false, space: null, stock: null },
  { id: 'p-2', kind: 'PERSON', name: 'Марко Илиев', parts: [], archived: false, space: null, stock: null },
  { id: 't-1', kind: 'TEAM', name: 'Екипа 1', parts: ['p-1', 'p-2'], archived: false, space: null, stock: null },
  { id: 's-1', kind: 'SPACE', name: 'Мала сала', parts: [], archived: false, space, stock: null },
  { id: 'e-1', kind: 'EQUIPMENT', name: 'Столици', parts: [], archived: false, space: null, stock: { total: 50, outOfUse: 5 } },
]
const choice = (one, more) => ({ resourceId: one.id, kind: one.kind, name: one.name, left: null, layouts: one.space?.layouts ?? [], problems: [], ...more })
const day = new Date(); day.setHours(18, 0, 0, 0)
const until = new Date(day.getTime() + 5 * 3600000)
const booking = { id: 'b-1', startsAt: day.toISOString(), endsAt: until.toISOString(), status: 'CONFIRMED', title: 'Свадба Ана и Иван', note: null, eventId: null, agreed: false, inquiryId: null }
const problem = (why, more) => ({ why, resource: null, bookingId: null, title: null, startsAt: null, limit: null, instead: [], ...more })

async function open(page, path, plan) {
  const sent = []
  await signIn(page, { userId: VENDOR, roles: ['VENDOR'] })
  await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
  await page.route('**/v1/api/**', async (route) => {
    const request = route.request()
    const at = new URL(request.url()).pathname.replace('/v1/api', '')
    const wrapped = (data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ success: status < 400, message: null, data }) })
    const bare = (data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) })
    if (request.method() !== 'GET') sent.push({ at, body: request.postDataJSON() })
    if (at === '/vendor-portal/me') return bare(ME)
    if (at === '/me/privileges') return wrapped(PRIVILEGES)
    if (at === '/vendor-portal/bookings') return bare([booking])
    if (at === '/vendor-portal/calendar') return wrapped([])
    if (at === '/vendor-portal/resources') return wrapped(RESOURCES)
    if (at === '/vendor-portal/plans') return wrapped([plan])
    if (at === '/vendor-portal/price-list') return wrapped([])
    if (at === '/vendor-portal/bookings/b-1/plan/choices') {
      return wrapped([choice(RESOURCES[0], { problems: [problem('BUSY', { resource: 'Ана Петрова', title: 'Матура', startsAt: day.toISOString() })] }),
        choice(RESOURCES[2]), choice(RESOURCES[3]), choice(RESOURCES[4], { left: 15 })])
    }
    if (at === '/vendor-portal/bookings/b-1/plan') {
      if (request.method() === 'GET') return wrapped(plan)
      return wrapped({ status: 409, errorCode: 'CONFLICT_TERM_TAKEN', detail: '„Мала сала“ прима најмногу 120 гости. Слободна е „Голема“.', validationErrors: { why: 'CAPACITY', resource: 'Мала сала', limit: '120', instead: 'Голема' } }, 409)
    }
    return wrapped(null)
  })
  await page.goto(path)
  return sent
}

const PLAN = { bookingId: 'b-1', title: booking.title, startsAt: booking.startsAt, endsAt: booking.endsAt, firm: true, place: 'Скопје', travelMinutes: null, guests: 121, serviceId: null, uses: [], problems: [] }

test('halls, teams and equipment are listed, and a new hall is written with its limits', async ({ page }) => {
  const sent = await open(page, '/mk/vendor/resources', PLAN)
  await expect(page.getByTestId('resource')).toHaveCount(5)
  await expect(page.getByText('45 од 50 за давање')).toBeVisible()
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/r1.png`, fullPage: true })
  await page.getByTestId('add-SPACE').click()
  await page.getByTestId('resource-name').fill('Голема сала')
  await page.getByTestId('space-max').fill('300')
  await page.getByTestId('add-layout').click()
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/r2.png` })
  await page.getByRole('dialog').getByText('Отстрани').click()
  await page.getByTestId('resource-save').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(sent.at(-1)).toMatchObject({ at: '/vendor-portal/resources', body: { kind: 'SPACE', name: 'Голема сала', space: { maxGuests: 300, layouts: [] }, stock: null } })
})

test('a hall over its capacity is refused by name, and 15 chairs are said to be free', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const broken = { ...PLAN, uses: [{ resourceId: 's-1', kind: 'SPACE', name: 'Мала сала', layout: null, quantity: 1, from: booking.startsAt, until: booking.endsAt, handedOutAt: null, returnedAt: null, damaged: 0 }],
    problems: [problem('CAPACITY', { resource: 'Мала сала', limit: 120, instead: [{ resourceId: 's-2', name: 'Голема', maxGuests: 300 }] })] }
  const sent = await open(page, '/mk/vendor/calendar', broken)
  await page.getByTestId('plan-conflicts').getByRole('button').click()
  const plan = page.getByTestId('booking-plan')
  await expect(plan.getByTestId('plan-problems')).toContainText('најмногу 120 гости. Слободно')
  await plan.getByTestId('plan-edit').click()
  await expect(plan).toContainText('слободни 15')
  await expect(plan).toContainText('„Ана Петрова“ е на „Матура“')
  await plan.getByTestId('pick-e-1').check()
  await plan.getByTestId('quantity-e-1').fill('15')
  await plan.getByTestId('plan-save').click()
  await expect(plan.getByRole('alert')).toContainText('Голема')
  expect(sent.at(-1).body.resources).toHaveLength(2)
  expect(sent.at(-1).body.resources[1]).toMatchObject({ resourceId: 'e-1', quantity: 15 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/r3.png`, fullPage: true })
})
