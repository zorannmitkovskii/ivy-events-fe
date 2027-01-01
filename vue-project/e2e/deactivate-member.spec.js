/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** A colleague leaves the agency only with all of their work handed over (AG-55). */
const EVENT = '8924484d-ff82-43f2-b8e2-405813312db9'
const person = (id, firstName, lastName, role) => ({ id, username: id, email: `${id}@example.com`, firstName, lastName, enabled: true, active: true, roles: [role], eventIds: [], packages: [], orgId: 'o' })

for (const width of [1280, 375]) {
  test(`every event gets somebody before the member goes (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
    let team = [person('own', 'Сара', 'Сопственик', 'AGENCY'), person('iva', 'Ивана', 'Петрова', 'AGENCY_MEMBER')]
    const sent = []
    await page.route('**/v1/api/**', (route) => {
      const request = route.request()
      const path = new URL(request.url()).pathname.replace('/v1/api', '')
      const json = (data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) })
      const ok = (data) => json({ success: true, data })
      if (path === '/admin/users/page') return json({ items: team, nextFirst: team.length, hasMore: false })
      if (path === '/me/privileges') return ok([{ type: 'AGENCY', owner: true, privileges: ['agency:team', 'agency:dashboard'] }])
      if (path === '/agency/organizers/iva/work') {
        return ok({ invites: 2, colleagues: [{ id: 'own', name: 'Сара Сопственик' }, { id: 'mar', name: 'Марта Илиева' }],
          events: [{ id: 'e1', name: 'Ана и Марко', date: '2099-06-12', leads: true, openTasks: 3 }, { id: 'e2', name: 'Годишнина', date: null, leads: false, openTasks: 1 }] })
      }
      if (path === '/agency/organizers/iva/deactivate') {
        sent.push(request.postDataJSON())
        if (sent.length === 1) return json({ success: false, message: 'Работата на членот се промени.' }, 409)
        team = team.slice(0, 1)
        return ok(null)
      }
      if (path === '/events' || path.includes('invites')) return path === '/events' ? json([]) : ok([])
      return ok(null)
    })
    await signIn(page, { userId: '11111111-1111-1111-1111-111111111111', eventId: EVENT, roles: ['AGENCY', 'USER'] })
    await page.goto('/mk/agency/users')

    // On a phone the actions are at the foot of the details.
    await page.getByTestId(width < 600 ? 'row-details' : 'row-menu').last().click()
    await expect(page.getByTestId('user-edit')).toBeVisible()
    await expect(page.getByTestId('user-delete')).toHaveCount(0)
    await page.getByTestId('user-deactivate').click()
    const dialog = page.locator('.ivy-modal')
    const rows = dialog.getByTestId('handover')
    await expect(rows.nth(0)).toContainText('Го води настанот · Отворени задачи: 3')
    await expect(rows.nth(0)).not.toContainText('без одговорен')
    await expect(dialog.getByTestId('leaving-invites')).toContainText('2')
    await dialog.getByTestId('deactivate-confirm').click()
    await expect(dialog.getByRole('alert')).toContainText('Ана и Марко')
    expect(sent).toHaveLength(0)

    await dialog.locator('#handover-all').selectOption('mar')
    await rows.nth(1).locator('select').selectOption('nobody')
    if (process.env.SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.SHOTS}/deactivate-${width}.png` }) }
    await dialog.getByTestId('deactivate-confirm').click()
    // Changed meanwhile: read again, and nothing chosen before is taken for granted.
    await expect(dialog.getByRole('alert')).toContainText('се промени')
    await expect(rows.nth(0).locator('select')).toHaveValue('')

    await dialog.locator('#handover-all').selectOption('own')
    await dialog.getByTestId('deactivate-confirm').click()
    await expect(dialog).toHaveCount(0)
    await expect(page.getByText('iva@example.com')).toHaveCount(0)
    expect(sent[0].handovers).toEqual([{ eventId: 'e1', to: 'mar' }, { eventId: 'e2', to: null }])
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/team-after-${width}.png` })
  })
}
