/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** The owner's reports on requests, team and vendors: one period, and every line opens its items (AG-119, AG-121, AG-122). */
const shot = async (page, name) => { if (process.env.SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }) } }
const line = (over) => ({ key: null, name: null, received: 11, offered: 10, open: 1, won: 4, lost: 6, percent: 40, averageDays: 10, requests: ['r1'], ...over })
const ANSWERS = {
  conversion: { total: line(), sources: ['Препорака', 'Инстаграм'], requests: [{ id: 'r1', name: 'Ивана', stage: 'WON', received: '2026-10-01', decided: '2026-10-11' }],
    bySource: [line({ key: 'Препорака', name: 'Препорака' }), line({ received: 1, open: 1, won: 0, lost: 0, percent: null, averageDays: null })], byOrganizer: [line({ key: 'a', name: 'Ана' })] },
  team: { days: 31, events: 1, tasks: 2, late: 1, undated: 3, eventItems: [{ id: 'e1', name: 'Заедничка свадба', date: '2026-12-20' }],
    taskItems: [{ id: 't1', title: 'Јави се на салата', eventId: 'e1', event: 'Заедничка свадба', due: '2026-12-10', late: true }, { id: 't2', title: 'Ничија', eventId: 'e1', event: 'Заедничка свадба', due: '2026-12-30', late: false }],
    lines: [{ who: 'MEMBER', id: 'a', name: 'Ана', events: ['e1'], tasks: [], late: 0, freeDays: 30, away: [] },
      { who: 'MEMBER', id: 'm', name: 'Марко', events: ['e1'], tasks: ['t1'], late: 1, freeDays: 28, away: [{ from: '2026-12-22', until: '2026-12-23' }] },
      { who: 'NOBODY', id: null, name: null, events: [], tasks: ['t2'], late: 0, freeDays: null, away: [] }] },
  vendors: { category: 'PHOTOGRAPHY', categories: ['PHOTOGRAPHY', 'FLOWERS'], items: [{ id: 's1', eventId: 'e1', event: 'Заедничка свадба', service: 'Снимање', date: '2026-10-10', outcome: 'COMPLETED', agreed: 500, paid: 200, currency: 'EUR' }],
    lines: [{ key: 'v', name: 'Фото Сина', completed: 2, ahead: 1, cancelled: 1, agreed: { EUR: 600, MKD: 30000 }, paid: { EUR: 200 }, rating: 4, ratings: 2, ratedEvents: 1, items: ['s1'] },
      { key: 'w', name: 'Фото Бор', completed: 0, ahead: 1, cancelled: 0, agreed: {}, paid: {}, rating: null, ratings: 0, ratedEvents: 0, items: [] }] },
}

for (const width of [1280, 375]) {
  test(`three reports (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    const asked = []
    await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
    await page.route('**/v1/api/**', (route) => {
      const url = new URL(route.request().url())
      const path = url.pathname.replace('/v1/api', '')
      const ok = (data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data }) })
      const report = path.match(/agency\/reports\/(\w+)(\/export)?$/)
      if (report) {
        asked.push({ report: report[1], file: Boolean(report[2]), ...Object.fromEntries(url.searchParams) })
        return report[2] ? route.fulfill({ status: 200, contentType: 'text/csv', body: 'Vendor' }) : ok(ANSWERS[report[1]])
      }
      if (path === '/me/privileges') return ok([{ type: 'AGENCY', owner: true, privileges: ['agency:reports', 'agency:finance'] }])
      return ok([])
    })
    await signIn(page, { userId: '11111111-1111-1111-1111-111111111111', roles: ['AGENCY', 'USER'], packages: [] })
    await page.goto('/mk/agency/reports/requests')

    const sources = page.getByTestId('figures-source')
    await expect(sources.locator('tr', { hasText: 'Препорака' })).toContainText('40%')
    await expect(sources.locator('tr', { hasText: 'Без внесен извор' })).toContainText('—')
    await sources.locator('tr', { hasText: 'Препорака' }).getByRole('button').click()
    await expect(sources.locator('.items')).toContainText('Ивана')
    await page.getByTestId('figures-choice').selectOption('Инстаграм')
    await expect.poll(() => asked.at(-1)?.source).toBe('Инстаграм')
    expect(asked.at(-1).from).toMatch(/-01-01$/)
    await shot(page, `report-requests-${width}`)

    await page.locator('.report-tabs').getByRole('link', { name: 'Тим', exact: true }).click()
    const team = page.getByTestId('figures-team')
    await expect(team.locator('tr', { hasText: 'Марко' })).toContainText('Отсутен')
    await expect(team.locator('tr', { hasText: 'Недоделено' })).toBeVisible()
    await team.locator('tr', { hasText: 'Марко' }).getByRole('button').click()
    await expect(team.getByRole('link', { name: 'Јави се на салата' })).toHaveAttribute('href', /agency\/tasks\?event=e1/)
    await shot(page, `report-team-${width}`)
    const before = asked.length
    await page.getByTestId('figures-from').fill('')
    await expect(page.getByRole('alert')).toBeVisible()
    expect(asked).toHaveLength(before)

    await page.goto('/mk/agency/reports/vendors')
    const vendors = page.getByTestId('figures-vendors')
    await expect(vendors.locator('tr', { hasText: 'Фото Сина' })).toContainText('4 / 5 од 1 завршен настан')
    await expect(page.getByTestId('figures-choice')).toHaveValue('PHOTOGRAPHY')
    await vendors.locator('tr', { hasText: 'Фото Сина' }).getByRole('button').click()
    await shot(page, `report-vendors-${width}`)
    await page.getByRole('button', { name: 'Извоз CSV' }).click()
    await expect.poll(() => asked.at(-1)).toMatchObject({ file: true, category: 'PHOTOGRAPHY' })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })
}
