/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** One job from the order to the day itself (VD-52, VD-53, VD-54). */

const ME = { vendorId: 'v-1', slug: 'eho', name: 'Студио Ехо', type: 'PHOTOGRAPHY', capabilities: ['CALENDAR', 'GALLERY'], approvalStatus: 'APPROVED' }
const ALL = ['overview', 'inquiries', 'quotes', 'calendar', 'profile', 'settings', 'team', 'bookings', 'work'].map((one) => `vendor:${one}`)
const soon = (hours) => new Date(Date.now() + hours * 3600000).toISOString()
const JOB = {
  bookingId: 'b-1', title: 'Свадба Ана и Иван', startsAt: soon(3), endsAt: soon(10), firm: true, cancelled: false, written: true,
  address: 'Сала Арка, Скопје', contactName: 'Ива', contactPhone: '+389 70 111 222', arrivesAt: soon(2), duties: 'Фотографирање на церемонија', schedule: '16:00 подготовка\n17:00 почеток',
  guests: 120, services: [{ name: 'Фотографирање', quantity: 8, unit: 'HOUR' }], with: ['Марко Илиев'], files: [{ id: 'f-1', name: 'plan.pdf' }],
  agency: null, stamp: 's-1', mine: null, receipts: [], changes: [], cancelledBecause: null, manages: true,
}
const ORDER = { serviceId: 's-1', agency: 'Агенција Сонце', event: 'Гала вечер', service: 'Фотографирање', date: '2027-06-12', arrivesAt: '16:00:00', endsAt: null, place: 'Сала Арка', version: 1, open: true, bookingId: null }

async function open(page, path, { job = JOB, roles = ['VENDOR'], privileges = ALL, width = 1280, offline = { on: false } } = {}) {
  const sent = []
  let now = job
  let tasks = []
  let marks = []
  await page.setViewportSize({ width, height: 900 })
  await signIn(page, { userId: '33333333-3333-3333-3333-333333333333', eventId: 'none', roles, email: 'ana@example.com' })
  await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
  await page.route('**/v1/api/**', (route) => {
    const asked = route.request()
    const at = new URL(asked.url()).pathname.replace('/v1/api', '')
    const how = asked.method()
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
    const ok = (data) => json({ success: true, data })
    let body = null
    try { body = asked.postDataJSON() } catch { /* a file */ }
    if (at === '/vendor-portal/jobs/b-1/marks' && how === 'POST' && offline.on) return route.abort('internetdisconnected')
    if (how !== 'GET') sent.push({ how, at, body })
    if (at === '/vendor-portal/me') return json(ME)
    if (at === '/me/privileges') return ok([{ type: 'VENDOR', owner: roles.includes('VENDOR'), privileges }])
    if (at === '/vendor-portal/bookings') return json([{ id: 'b-7', title: 'Веќе договорено', status: 'CONFIRMED', startsAt: '2027-06-12T14:00:00Z', endsAt: '2027-06-12T21:00:00Z' }])
    if (at === '/vendor-portal/tags') return json([])
    if (at === '/vendor-portal/jobs/b-1') { if (how === 'PUT') now = { ...now, ...body, mine: false, stamp: 's-2' }; return ok(now) }
    if (at === '/vendor-portal/jobs/b-1/receipt') { now = { ...now, mine: true, receipts: [{ name: 'Ана Петрова', at: soon(0), current: true }] }; return ok(now) }
    if (at === '/vendor-portal/jobs/b-1/tasks/apply') {
      tasks = body.lines.map((one, i) => ({ id: `t-${i}`, ...one, dueAt: soon(one.minutes / 60), who: null, doneAt: null, mine: true }))
      return ok(tasks)
    }
    if (at.endsWith('/done')) { const id = at.split('/').at(-2); tasks = tasks.map((one) => (one.id === id ? { ...one, doneAt: soon(0), doneBy: 'Ана Петрова' } : one)); return ok(tasks) }
    if (at === '/vendor-portal/jobs/b-1/tasks') return ok(tasks)
    if (at === '/vendor-portal/jobs/b-1/marks') {
      if (how === 'POST' && !marks.some((one) => one.id === body.id)) marks = [...marks, { ...body, by: 'Ана Петрова', mine: true, solvedAt: null }]
      return ok(marks)
    }
    if (at === '/vendor-portal/jobs/b-1/delivery') return ok({ deliverBy: null, closedAt: null, versions: [], clientAnswers: true, owed: [] })
    if (at === '/vendor-portal/job-templates' || at === '/vendor-portal/resources' || at === '/vendor-portal/agencies' || at === '/vendor-portal/agencies/requests') return ok([])
    if (at === '/vendor-portal/agency-orders') return ok([ORDER])
    if (at === '/vendor-portal/agency-orders/s-1') return ok(JOB)
    if (at === '/vendor-portal/my-tasks') return ok([{ id: 't-9', bookingId: 'b-1', job: JOB.title, title: 'Подготви опрема', dueAt: soon(1), proof: 'NONE' }])
    if (at === '/vendor-portal/my-work') return ok({ linked: true, times: [], tasks: [{ bookingId: 'b-1', title: JOB.title, startsAt: JOB.startsAt, endsAt: JOB.endsAt, place: 'Сала Арка', guests: 120, with: [], firm: true }] })
    return ok(null)
  })
  await page.goto(path)
  return sent
}
const shot = (page, name) => (process.env.SHOTS ? page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }) : null)
const fits = async (page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

for (const width of [390, 1280]) {
  test(`the order is read, confirmed, and asks again after a change (${width})`, async ({ page }) => {
    const sent = await open(page, '/mk/vendor/jobs/b-1', { width })
    await expect(page.getByTestId('job-card')).toContainText('Сала Арка')
    await page.getByTestId('job-confirm').click()
    await expect(page.getByTestId('job-confirmed')).toBeVisible()
    expect(sent[0]).toMatchObject({ at: '/vendor-portal/jobs/b-1/receipt', body: { stamp: 's-1' } })
    await page.getByTestId('task-apply').click()
    await expect(page.getByTestId('job-task')).toHaveCount(6)
    await page.getByTestId('job-task').first().getByTestId('task-finish').click()
    await expect(page.getByTestId('job-tasks')).toContainText('(1/6)')
    await page.getByTestId('job-task').filter({ hasText: 'резервна копија' }).getByTestId('task-finish').click()
    await expect(page.getByTestId('task-note')).toBeVisible()
    await page.keyboard.press('Escape')
    await fits(page)
    await shot(page, `job-${width}`)
    await page.getByTestId('job-edit').click()
    await page.getByTestId('job-duties').fill('И семејни фотографии')
    await shot(page, `job-form-${width}`)
    await page.getByTestId('job-save').click()
    await expect(page.getByTestId('job-changed')).toBeVisible()
  })
}

test('a press without a connection stays on the phone and is sent once (VD-54)', async ({ page }) => {
  const offline = { on: true }
  const sent = await open(page, '/mk/vendor/jobs/b-1', { width: 390, offline, job: { ...JOB, manages: false } })
  await page.getByTestId('mark-ARRIVED').click()
  await expect(page.getByTestId('marks-unsent')).toBeVisible()
  await expect(page.getByTestId('mark-ARRIVED')).toBeDisabled()
  await page.getByTestId('mark-LATE').click()
  await page.getByTestId('mark-minutes').fill('20')
  await page.getByTestId('mark-send').click()
  await shot(page, 'job-day-offline')
  await page.reload()
  await expect(page.getByTestId('job-mark')).toHaveCount(2)
  offline.on = false
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(page.getByTestId('marks-unsent')).toHaveCount(0)
  await expect(page.getByTestId('job-mark')).toHaveCount(2)
  expect(sent.filter((one) => one.at.endsWith('/marks')).map((one) => one.body.kind)).toEqual(['ARRIVED', 'LATE'])
  await expect(page.getByTestId('job-edit')).toHaveCount(0)
})

test('an agency\'s order is received with the hour it ends, and opens as a job (VD-52)', async ({ page }) => {
  const sent = await open(page, '/mk/vendor/agencies', { width: 390 })
  await page.getByTestId('order-receive').click()
  await expect(page.getByTestId('order-booking').locator('option')).toHaveCount(2)
  await page.getByTestId('order-ends').fill('23:00')
  await shot(page, 'order-receive')
  await page.getByTestId('order-take').click()
  await expect(page).toHaveURL(/vendor\/jobs\/b-1$/)
  expect(sent[0]).toMatchObject({ at: '/vendor-portal/agency-orders/s-1', body: { bookingId: null, endsAt: '23:00' } })
})

test('a performer sees their own tasks first and opens the job (VD-53)', async ({ page }) => {
  await open(page, '/mk/vendor/work', { width: 390, roles: ['VENDOR_MEMBER'], privileges: ['vendor:work'] })
  await expect(page.getByTestId('my-todo')).toContainText('Подготви опрема')
  await shot(page, 'my-work')
  await page.getByTestId('my-task').getByRole('link').click()
  await expect(page.getByTestId('job-day')).toBeVisible()
})

test('the vendor asks the agency for a change and calls the job off with a reason (VD-55)', async ({ page }) => {
  const agency = { serviceId: 's-1', agency: 'Агенција Сонце', event: 'Гала вечер', service: 'Фотографирање', version: 1, open: true, otherTerm: null }
  const asked = { id: 'c-1', status: 'ASKED', askedBySide: 'VENDOR', startsAt: soon(4), endsAt: JOB.endsAt, wasStartsAt: JOB.startsAt, wasEndsAt: JOB.endsAt, place: 'Сала Езеро', wasPlace: 'Сала Арка', scope: 'И дрон', answerBy: soon(2), note: null }
  const sent = await open(page, '/mk/vendor/jobs/b-1', { width: 390, job: { ...JOB, agency } })
  await page.route('**/vendor-portal/jobs/b-1/changes', (route) => {
    sent.push({ at: 'changes', body: route.request().postDataJSON() })
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: { ...JOB, agency, changes: [asked] } }) })
  })
  await page.getByTestId('date-ask').click()
  await expect(page.getByTestId('date-send')).toBeDisabled()
  await page.getByTestId('change-place').fill('Сала Езеро')
  await page.getByTestId('change-scope').fill('И дрон')
  await page.getByTestId('date-send').click()
  await expect(page.getByTestId('date-change-open')).toContainText('Сала Езеро')
  expect(sent[0].body).toMatchObject({ startsAt: JOB.startsAt, endsAt: JOB.endsAt, place: 'Сала Езеро', scope: 'И дрон', answerBy: null })
  await page.getByTestId('date-change-open').scrollIntoViewIfNeeded()
  await shot(page, 'job-change')
  await page.getByTestId('job-call-off').click()
  await page.getByTestId('job-off-reason').fill('Болест')
  await page.getByTestId('job-off-send').click()
  await expect.poll(() => sent.at(-1)).toMatchObject({ at: '/vendor-portal/jobs/b-1/cancel', body: { reason: 'Болест' } })
})

test('versions are handed over, a hall leaves a record, and a closed job is only read (VD-56)', async ({ page }) => {
  const sent = []
  let given = { deliverBy: null, closedAt: null, versions: [], clientAnswers: false, owed: [{ currency: 'MKD', amount: 15000 }] }
  await open(page, '/mk/vendor/work', { width: 390, job: { ...JOB, startsAt: soon(-20), endsAt: soon(-12) } })
  await page.route('**/vendor-portal/jobs/b-1/{delivery,closing}**', async (route) => {
    const how = route.request().method()
    const body = route.request().postDataJSON()
    if (how !== 'GET') sent.push({ how, body })
    if (route.request().url().endsWith('/closing')) given = { ...given, closedAt: how === 'POST' ? soon(0) : null }
    else if (how === 'POST') given = { ...given, versions: [{ id: `v-${given.versions.length}`, version: given.versions.length + 1, ...body, sentAt: soon(0), by: 'Ана Петрова', status: 'SENT' }, ...given.versions.map((one) => ({ ...one, status: 'REPLACED' }))] }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: given }) })
  })
  await page.getByTestId('my-task').getByRole('link').click()
  await page.getByTestId('deliver-open').click()
  await page.getByTestId('deliver-url').fill('https://photos.example/1')
  await page.getByTestId('deliver-send').click()
  await expect(page.getByTestId('delivery-version')).toHaveCount(1)
  await page.getByTestId('deliver-open').click()
  await page.getByTestId('deliver-RECORD').check()
  await page.getByTestId('deliver-note').fill('Салата е предадена')
  await page.getByTestId('job-delivery').screenshot({ path: process.env.SHOTS ? `${process.env.SHOTS}/job-deliver.png` : undefined })
  await page.getByTestId('deliver-send').click()
  await expect(page.getByTestId('delivery-status')).toHaveText(['чека одговор', 'заменета со понова'])
  expect(sent[1].body).toEqual({ kind: 'RECORD', url: null, note: 'Салата е предадена', expiresAt: null })
  await expect(page.getByTestId('job-owed')).toContainText('15.000')
  await page.getByTestId('job-close').click()
  await page.getByRole('button', { name: 'Затвори ја работата' }).last().click()
  await expect(page.getByTestId('job-closed')).toBeVisible()
  await expect(page.getByTestId('job-edit')).toHaveCount(0)
  await expect(page.getByTestId('job-owed')).toBeVisible()
  await fits(page)
  await shot(page, 'job-closed')
})
