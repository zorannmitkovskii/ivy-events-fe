/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** A new draft from another event's plan: chosen parts, the new dates shown first, one draft for a double click (AG-50). */
const OWNER = '11111111-1111-1111-1111-111111111111'
const SOURCE = 'aaaaaaaa-0000-0000-0000-000000000001'
const MADE = 'aaaaaaaa-0000-0000-0000-000000000009'
const ROW = { eventId: SOURCE, name: 'Свадба на Марија', categoryType: 'WEDDING', status: 'ACTIVE', planning: 'ACTIVE', date: '2099-06-12', daysUntil: 90, location: 'Скопје',
  client: 'Марија', lead: { id: OWNER, name: 'Ана' }, myRole: null, tasksTotal: 2, tasksDone: 1, overdueTasks: 0, guestCount: 12, confirmedCount: 7, declinedCount: 1, awaitingCount: 4,
  responseRate: 67, plannedBudget: 0, spentBudget: 0, vendorsAwaiting: 0, nextStep: null, invitation: 'NONE', mayEditInvitation: true }

for (const [width, view] of [[1280, 'table'], [375, 'cards']]) {
  test(`the plan goes on, the people do not (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    const sent = []
    await page.addInitScript((shown) => {
      localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2'); localStorage.setItem('ivy.agencyEvents.view', shown)
    }, view)
    await page.route('**/v1/api/**', async (route) => {
      const request = route.request()
      const url = new URL(request.url())
      const path = url.pathname.replace('/v1/api', '')
      const plain = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
      const ok = (data) => plain({ success: true, data })
      if (path === '/me/privileges') return ok([{ type: 'AGENCY', owner: true, privileges: ['agency:dashboard', 'agency:events'] }])
      if (path === '/analytics/agency/events') return ok({ viewer: 'OWNER', available: 1, rows: [ROW], organizers: [] })
      if (path === '/crm/clients') return ok([{ id: 'c1', name: 'Ива Стојанова' }])
      if (path === `/events/${SOURCE}/structure`) {
        const day = url.searchParams.get('date')
        return ok({ eventId: SOURCE, name: ROW.name, categoryType: 'WEDDING', typeCode: 'WEDDING', date: '2099-06-12', tables: 10, seats: 80, currency: 'MKD',
          tasks: [{ title: 'Изберете сала', date: day ? '2025-01-10' : null }, { title: 'Пробно мени', date: day ? '2098-08-20' : null }],
          program: [{ time: '18:30', description: 'Пречек' }], budget: [{ category: 'VENUE', items: 1, planned: 90000 }, { category: 'FLOWERS', items: 2, planned: 20000 }] })
      }
      if (path === '/crm/clients/c1/events') { sent.push(request.postDataJSON()); await new Promise((done) => setTimeout(done, 300)); return ok({ id: 'l1', convertedEventId: MADE }) }
      if (path === `/events/${MADE}`) return plain({ id: MADE, name: 'Свадба на Ива', categoryType: 'WEDDING', status: 'DRAFT', date: '2098-09-19', invitation: null })
      return ok(path === '/events' ? [] : null)
    })
    await signIn(page, { userId: OWNER, eventId: 'none', lang: 'mk', roles: ['AGENCY', 'USER'] })
    await page.goto('/mk/agency/events')
    await page.getByTestId('event-copy').click()
    const dialog = page.locator('.ivy-modal')
    await expect(dialog).toContainText('Гости, контакти')
    await expect(dialog.locator('.parts > .part')).toHaveCount(4)
    await dialog.getByTestId('dup-create').click()
    await expect(dialog.getByRole('alert')).toBeVisible()
    await dialog.locator('#dup-name').fill('Свадба на Ива')
    await dialog.locator('#dup-date').fill('19.09.2098')
    await dialog.locator('#dup-date').blur()
    await expect(dialog.getByTestId('dup-dates')).toContainText('20.08.2098')
    await expect(dialog.getByTestId('dup-dates')).toContainText('веќе поминат датум: 1')
    await dialog.locator('#dup-client').selectOption('c1')
    await dialog.getByText('Цвеќе').click()
    await dialog.getByText('План на сала').click()
    if (process.env.SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.SHOTS}/duplicate-${width}.png` }) }
    expect(sent, 'nothing is made before it is confirmed').toHaveLength(0)
    await dialog.getByTestId('dup-create').dblclick()
    await expect(page).toHaveURL(/\/dashboard\/events/)
    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject({ date: '2098-09-19', withInvitation: false, status: 'DRAFT', copyOf: { eventId: SOURCE, parts: ['BUDGET', 'TASKS', 'PROGRAM'], categories: ['VENUE'] } })
    expect(sent[0].clientRequestId).toBeTruthy()
  })
}
