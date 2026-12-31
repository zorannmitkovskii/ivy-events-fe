import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** AG-12: an event planned without an invitation gets one in the editor, on the same event; unclear replies wait for the host. */
const EVENT = '15151515-1515-1515-1515-151515151515'
const json = (data) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(data) })
const ok = (data) => json({ success: true, data })
const WAITING = [
  { id: 'r-1', reason: 'SAME_NAME', at: '2027-01-03T10:00:00+01:00',
    reply: { name: 'Марко Петров', email: 'marko@example.com', phone: null, status: 'CONFIRMED', note: null, dietary: 'vegan', allergies: 'Ореви', source: 'ONLINE' },
    listed: { name: 'Марко Петров', email: null, phone: '070 111 222', status: 'PENDING', note: null, dietary: null, allergies: null, table: 'Маса 3', source: null } },
  { id: 'r-2', reason: 'ANSWERED_BEFORE', at: '2027-01-03T11:00:00+01:00',
    reply: { name: 'Ива Илиева', email: 'iva@example.com', status: 'DECLINED', source: 'ONLINE' },
    listed: { name: 'Ива Илиева', email: 'iva@example.com', status: 'CONFIRMED', source: 'MANUAL' } },
]
const GUEST = { id: 'g-1', eventId: EVENT, name: 'Ана Петрова', inviteStatus: 'CONFIRMED', replySource: 'ONLINE', numOfGuests: 1, email: 'ana@example.com' }

async function open(page, { invitation = null } = {}) {
  const calls = []
  let waiting = [...WAITING]
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route('**/v1/api/**', (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace('/v1/api', '')
    if (request.method() !== 'GET') calls.push(`${request.method()} ${path} ${request.postData() || ''}`)
    if (path.startsWith(`/events/${EVENT}/waiting-replies`)) {
      if (request.method() === 'POST') waiting = waiting.filter((one) => !path.endsWith(one.id))
      return route.fulfill(ok(waiting))
    }
    if (path === '/guests/g-1/answers') return route.fulfill(ok([{ at: '2027-01-03T10:00:00+01:00', from: { status: 'PENDING', source: null, people: 1 }, to: { status: 'CONFIRMED', source: 'ONLINE', people: 1 } }]))
    if (path === `/events/${EVENT}`) return route.fulfill(json({ id: EVENT, name: 'Годишна средба', categoryType: 'CORPORATE', status: 'DRAFT', date: '2099-06-12', orgId: 'o-1', invitation }))
    if (path === `/events/${EVENT}/invitation`) return route.fulfill(json({ id: EVENT, invitation: { invitationName: 'coastal-breeze' } }))
    if (path === '/events') return route.fulfill(json([{ id: EVENT, name: 'Годишна средба', categoryType: 'CORPORATE', status: 'DRAFT', invitation }]))
    if (path.includes('/invitation-templates')) return route.fulfill(json([{ id: 'tpl-1', name: 'Coastal', path: 'invitations/coastal-breeze', active: true }]))
    if (path.endsWith('/event-tables') || path === '/events/workspace') return route.fulfill(json([]))
    if (path === '/guests/page/households') return route.fulfill(ok({ content: [GUEST], page: 0, size: 50, totalElements: 1, totalPages: 1, totalEntries: 1, matches: 1, totals: { total: 1, confirmed: 1, pending: 0, declined: 0 } }))
    return route.fulfill(ok(null))
  })
  await page.route('**/public/invitation-templates/**', (route) => route.fulfill(json([{ id: 'tpl-1', name: 'Coastal', path: 'invitations/coastal-breeze', active: true }])))
  await signIn(page, { userId: '12121212-1212-1212-1212-121212121212', eventId: EVENT, lang: 'mk', roles: ['AGENCY', 'USER'] })
  return calls
}

test('the chosen design goes on the same event and opens in the editor; leaving and coming back makes no second event', async ({ page }) => {
  const calls = await open(page)
  await page.goto('/mk/dashboard/events/invitations?from=dashboard&then=edit')
  for (let i = 0; i < 2; i++) {
    await page.getByTestId('invitation-card-use').first().click()
    await page.getByRole('button', { name: 'Продолжи' }).click()
    await expect(page).toHaveURL(new RegExp(`/mk/invitations/coastal-breeze\\?.*eventId=${EVENT}`))
    if (i === 0) await page.goto('/mk/dashboard/events/invitations?from=dashboard&then=edit')
  }
  expect(calls.filter((call) => call.startsWith('PUT') && call.includes('/invitation')).length).toBe(2)
  expect(calls.filter((call) => /^POST \/events( |\/full)/.test(call))).toEqual([])
})

for (const width of [360, 1280]) {
  test(`the host says whose an unclear reply is, at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 })
    const calls = await open(page, { invitation: { invitationName: 'coastal-breeze' } })
    await page.goto('/mk/dashboard/events/guests')
    const panel = page.getByTestId('waiting-replies')
    await expect(panel).toContainText('Одговори за проверка: 2')
    const first = panel.getByTestId('waiting-reply').first()
    await expect(first).toContainText('Дали е истото лице?')
    await expect(first).toContainText('Алергии: Ореви')
    await expect(first).toContainText('Маса: Маса 3')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    if (process.env.SHOTS) await panel.screenshot({ path: `${process.env.SHOTS}/waiting-${width}.png` })
    await first.getByTestId('waiting-same').click()
    await expect(panel).toContainText('Одговори за проверка: 1')
    await expect(panel.getByTestId('waiting-other')).toHaveCount(0)
    await panel.getByTestId('waiting-drop').click()
    await page.getByTestId('confirm-ok').click()
    await expect(panel).toHaveCount(0)
    expect(calls.filter((call) => call.includes('waiting-replies'))).toEqual([
      `POST /events/${EVENT}/waiting-replies/r-1 {"as":"MERGED"}`, `POST /events/${EVENT}/waiting-replies/r-2 {"as":"DISMISSED"}`,
    ])

    await page.locator('tr.clickable-row .guest-name').click()
    await page.getByTestId('guest-history').locator('summary').click()
    await expect(page.getByTestId('guest-history')).toContainText('Без одговор → Доаѓа (одговор на поканата)')
  })
}
