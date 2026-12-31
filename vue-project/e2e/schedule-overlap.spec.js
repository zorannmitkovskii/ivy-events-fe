import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** AG-60: a meeting beside another one is told with its hours, and kept only with a reason. */
const EVENT = 'aaaaaaaa-0000-0000-0000-000000000001'
const OTHER = 'bbbbbbbb-0000-0000-0000-000000000001'
const ok = (data) => ({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, message: null, data }) })

for (const width of [360, 1280]) {
  test(`an overlapping meeting asks for a reason (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
    const sent = []
    await page.route('**/v1/api/**', (route) => {
      const path = new URL(route.request().url()).pathname.replace(/^.*\/v1\/api/, '')
      if (path === `/events/${EVENT}/calendar`) {
        if (route.request().method() !== 'POST') return route.fulfill(ok({ currency: 'EUR', items: [] }))
        const body = route.request().postDataJSON()
        sent.push(body)
        if (body.overlapReason && body.accepted.includes(OTHER)) return route.fulfill(ok({ id: 'x' }))
        return route.fulfill({ ...ok(null), status: 422, body: JSON.stringify({ success: false, message: 'x', data: { status: 422, errorCode: 'BR_SCHEDULE_OVERLAP', validationErrors: { [OTHER]: 'ORGANIZER|2027-06-11T12:00|2027-06-11T14:00|' } } }) })
      }
      if (path === `/events/${EVENT}/agency-team`) return route.fulfill(ok({ members: [{ id: 'p1', name: 'Ивана', lead: true }], others: [] }))
      if (path === `/events/${EVENT}`) return route.fulfill({ ...ok(null), body: JSON.stringify({ id: EVENT, name: 'Свадба', categoryType: 'WEDDING', status: 'ACTIVE', date: '2099-10-03' }) })
      if (path === `/events/${EVENT}/my-access`) return route.fulfill({ ...ok(null), body: JSON.stringify({ scopes: ['event:read', 'event:write', 'budget:read', 'budget:write'] }) })
      return route.fulfill(ok(null))
    })
    await signIn(page, { userId: '11111111-1111-1111-1111-111111111111', eventId: EVENT, lang: 'mk', roles: ['AGENCY', 'USER'] })
    await page.goto('/mk/dashboard/events/calendar')
    await page.getByTestId('calendar-add').click()
    await page.getByTestId('entry-title').fill('Дегустација')
    await page.getByTestId('entry-time').fill('13:00')
    await page.getByTestId('entry-until').fill('15:00')
    await page.getByTestId('entry-organizer').selectOption('p1')
    await page.getByRole('button', { name: 'Зачувај' }).click()
    await expect(page.getByTestId('overlap')).toContainText('Ист организатор: 11.06.2027, 12:00–14:00 · друг настан на агенцијата')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await page.getByTestId('overlap-reason').fill('Иста сала')
    await page.getByRole('button', { name: 'Зачувај' }).click()
    await expect(page.locator('.ivy-modal')).toHaveCount(0)
    expect(sent[1]).toMatchObject({ until: '15:00', organizerId: 'p1', overlapReason: 'Иста сала', accepted: [OTHER] })
  })
}
