/* global process, Buffer */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** Inviting by role, one's own jobs, days off and handing over the work of somebody who leaves (VD-50, VD-51). */

const OWNER = '33333333-3333-3333-3333-333333333333'
const ME = { vendorId: 'v-1', slug: 'eho', name: 'Студио Ехо', type: 'PHOTOGRAPHY', capabilities: ['CALENDAR', 'GALLERY'], approvalStatus: 'APPROVED' }
const ALL = ['overview', 'inquiries', 'quotes', 'calendar', 'portfolio', 'profile', 'settings', 'team', 'bookings', 'work'].map((one) => `vendor:${one}`)
const person = (id, name, more) => ({ id, kind: 'PERSON', name, parts: [], archived: false, space: null, stock: null, userId: null, ...more })

async function open(page, path, { roles = ['VENDOR'], privileges = ALL, mine = null, width = 1280 } = {}) {
  const sent = []
  let invites = []
  let times = [{ id: 'm-1', resourceId: 'p-2', name: 'Марко Илиев', kind: 'LEAVE', startsAt: '2027-06-10T06:00:00Z', endsAt: '2027-06-12T20:00:00Z', note: 'Одмор' }]
  await page.setViewportSize({ width, height: 900 })
  await signIn(page, { userId: OWNER, eventId: 'none', roles, email: 'ana@example.com' })
  await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
  await page.route('**/v1/api/**', (route) => {
    const asked = route.request()
    const url = new URL(asked.url())
    const at = url.pathname.replace('/v1/api', '')
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    const ok = (data) => json({ success: true, data })
    if (asked.method() !== 'GET') sent.push({ how: asked.method(), at: at + url.search, body: asked.postDataJSON() })
    if (at === '/vendor-portal/me') return json(ME)
    if (at === '/me/privileges') return ok([{ type: 'VENDOR', owner: roles.includes('VENDOR'), privileges }])
    if (at === '/vendor-portal/tags') return json([])
    if (at === '/vendor-portal/invites') {
      if (asked.method() === 'GET') return ok(invites)
      invites = [{ id: 'i-1', status: 'PENDING', expiresAt: '2027-01-08T10:00:00Z', ...asked.postDataJSON() }]
      return ok({ invite: invites[0], token: 'tok', emailSent: true })
    }
    if (at === '/vendor-portal/invites/i-1') { invites = []; return ok(null) }
    if (at === '/vendor-portal/users') return json([{ id: 'u-1', email: 'marko@example.com', firstName: 'Марко', lastName: 'Илиев', role: 'PERFORMER' }])
    if (at === '/vendor-portal/users/u-1/leaving') return json({ resourceId: 'p-2', jobs: [{ bookingId: 'b-1', title: 'Свадба Ана и Иван', startsAt: '2027-06-12T16:00:00Z' }], inquiries: 2 })
    if (at === '/vendor-portal/users/u-1') {
      return url.searchParams.get('to') === 'p-1' && sent.length < 2
        ? json({ status: 409, errorCode: 'CONFLICT_TERM_TAKEN', detail: 'x', validationErrors: { why: 'AWAY', resource: 'Ана Петрова' } }, 409) : json(null)
    }
    if (at === '/vendor-portal/resources') return ok([person('p-1', 'Ана Петрова'), person('p-2', 'Марко Илиев', { userId: 'u-1' })])
    if (at === '/vendor-portal/member-times') return ok(times)
    if (at.endsWith('/times')) { times = [...times, { id: 'm-2', resourceId: 'p-1', name: 'Ана Петрова', ...asked.postDataJSON() }]; return ok(times) }
    if (at === '/vendor-portal/my-work') return ok(mine)
    if (at === '/public/vendor-invites/tok') return ok({ vendorName: 'Студио Ехо', email: 'ana@example.com', role: 'PERFORMER', status: 'PENDING' })
    if (at === '/public/vendor-invites/old') return ok({ vendorName: 'Студио Ехо', email: 'ana@example.com', role: 'PERFORMER', status: 'EXPIRED' })
    return ok(null)
  })
  await page.goto(path)
  return sent
}

const shot = (page, name) => (process.env.SHOTS ? page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }) : null)
const fits = async (page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

for (const width of [390, 1280]) {
  test(`the owner invites by role, withdraws, and hands over the work of who leaves (${width})`, async ({ page }) => {
    const sent = await open(page, '/mk/vendor/team', { width })
    await page.getByRole('button', { name: '+ Покани член' }).click()
    await page.getByTestId('invite-email').fill('nov@example.com')
    await page.getByTestId('invite-role').selectOption('FINANCE')
    await page.getByRole('button', { name: 'Испрати покана' }).click()
    await expect(page.getByTestId('invite-link').locator('input')).toHaveValue(/\/mk\/vendor-invite\?token=tok$/)
    await expect(page.getByTestId('open-invite')).toContainText('Финансии')
    expect(sent[0]).toMatchObject({ at: '/vendor-portal/invites', body: { email: 'nov@example.com', role: 'FINANCE' } })
    await fits(page)
    await shot(page, `team-${width}`)
    await page.getByRole('button', { name: 'Повлечи' }).click()
    await expect(page.getByTestId('open-invite')).toHaveCount(0)

    await page.getByTestId('member-remove').click()
    await expect(page.getByRole('dialog')).toContainText('Идни ангажмани: 1')
    await page.getByTestId('leaving-to').selectOption('p-1')
    await shot(page, `leaving-${width}`)
    await page.getByTestId('leaving-remove').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(sent.at(-1)).toMatchObject({ how: 'DELETE', at: '/vendor-portal/users/u-1?to=p-1' })
  })

  test(`a day off is written for one person (${width})`, async ({ page }) => {
    const sent = await open(page, '/mk/vendor/resources', { width })
    const times = page.getByTestId('member-times')
    await expect(times).toContainText('Одмор')
    await page.getByTestId('time-from').fill('2027-07-01T08:00')
    await page.getByTestId('time-to').fill('2027-07-02T20:00')
    await page.getByTestId('time-add').click()
    await expect(times.getByRole('listitem')).toHaveCount(2)
    expect(sent.at(-1)).toMatchObject({ at: '/vendor-portal/resources/p-1/times', body: { kind: 'LEAVE', note: null } })
    await fits(page)
    await shot(page, `times-${width}`)
  })

  test(`a performer sees their own jobs and is brought there from everywhere else (${width})`, async ({ page }) => {
    const today = new Date(); today.setHours(18, 0, 0, 0)
    const mine = { linked: true, times: [{ id: 'm-1', kind: 'SHIFT', startsAt: '2027-06-10T06:00:00Z', endsAt: '2027-06-10T14:00:00Z', note: null }], tasks: [
      { bookingId: 'b-1', title: 'Свадба Ана и Иван', startsAt: today.toISOString(), endsAt: new Date(today.getTime() + 4 * 3600000).toISOString(), firm: true, place: 'Скопје', guests: 120, with: ['Екипа 1'] }] }
    await open(page, '/mk/vendor/inbox', { roles: ['VENDOR_MEMBER'], privileges: ['vendor:work'], mine, width })
    await expect(page).toHaveURL(/\/vendor\/work/)
    await expect(page.getByTestId('my-task')).toContainText('Денес')
    await expect(page.getByTestId('my-times')).toContainText('Смена')
    await fits(page)
    await shot(page, `work-${width}`)
  })
}

test('the invited person accepts and comes into the portal; an expired link says so', async ({ page }) => {
  const sent = await open(page, '/mk/vendor-invite?token=tok', { roles: ['USER'] })
  await expect(page.getByText('Изведувач')).toBeVisible()
  await shot(page, 'vendor-invite')
  await page.getByTestId('vendor-invite-accept').click()
  await expect.poll(() => sent[0]).toMatchObject({ at: '/vendor-invites/accept', body: { token: 'tok' } })
  await open(page, '/mk/vendor-invite?token=old', { roles: ['USER'] })
  await expect(page.getByText('Поканата е истечена')).toBeVisible()
})
