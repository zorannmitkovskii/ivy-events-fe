import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** AG-54: the team's week, a clash with who is free, and an absence. */
const ANA = '11111111-1111-1111-1111-111111111111'
const IVAN = '22222222-2222-2222-2222-222222222222'
const EVENT = 'aaaaaaaa-0000-0000-0000-000000000001'
const ok = (data) => ({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, message: null, data }) })
const term = (more) => ({ id: 'm1', kind: 'MEETING', eventId: EVENT, event: 'Ева и Павле', title: 'Дегустација', from: '2027-06-11T12:00', until: '2027-06-11T14:00', clash: null, free: [], ...more })

for (const width of [360, 1280]) {
  test(`a clash goes to somebody free and both schedules change (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
    let given = false
    let away = null
    await page.route('**/v1/api/**', (route) => {
      const url = new URL(route.request().url())
      const path = url.pathname.replace(/^.*\/v1\/api/, '')
      if (path === '/analytics/agency/calendar') return route.fulfill(ok({ today: '2027-06-10', riskWindowDays: 30, entries: [], events: [] }))
      if (path === `/events/${EVENT}/calendar/m1/organizer`) { given = route.request().postDataJSON().organizerId === IVAN; return route.fulfill(ok({ id: 'm1' })) }
      if (path === '/analytics/agency/team-week/absences') { away = route.request().postDataJSON(); return route.fulfill({ status: 204 }) }
      if (path === '/analytics/agency/team-week') {
        expect(url.searchParams.get('from')).toBe('2027-06-10')
        const person = (id, name, terms, more) => ({ id, name, me: id === ANA, absences: [], terms, tasks: 2, late: 1, ...more })
        return route.fulfill(ok({ from: '2027-06-10', until: '2027-06-16', mayMove: true, people: [
          person(ANA, 'Ана', given ? [] : [term({ clash: { from: '2027-06-11T13:00', until: '2027-06-11T14:00' }, free: [IVAN] })],
            { absences: away ? [{ id: 'a1', userId: ANA, from: away.from, until: away.until, note: away.note }] : [] }),
          person(IVAN, 'Иван', given ? [term()] : [term({ id: 'm2', eventId: null, event: null, title: null })]),
        ] }))
      }
      return route.fulfill(ok(null))
    })
    await signIn(page, { userId: ANA, lang: 'mk', roles: ['AGENCY', 'USER'] })
    await page.goto('/mk/agency/calendar')
    await page.getByTestId('view-team').click()
    const ana = page.locator(`[data-person="${ANA}"]`)
    const ivan = page.locator(`[data-person="${IVAN}"]`)
    await expect(ana.getByTestId('team-term')).toContainText('13:00–14:00')
    await expect(ivan.getByTestId('team-term')).toContainText('Зафатено')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await page.screenshot({ path: test.info().outputPath('team.png'), fullPage: true })
    await ana.getByTestId('give-to').selectOption(IVAN)
    await expect(ivan.getByTestId('team-term')).toContainText('Дегустација')
    await expect(ana.getByTestId('team-term')).toHaveCount(0)

    await page.getByTestId('absence-open').click()
    await page.getByRole('button', { name: 'Зачувај' }).click()
    await expect(ana).toContainText('Отсутен')
    expect(away).toMatchObject({ userId: ANA, from: '2027-06-10', until: '2027-06-10' })
    await expect(page).toHaveURL(/view=team/)
  })
}
