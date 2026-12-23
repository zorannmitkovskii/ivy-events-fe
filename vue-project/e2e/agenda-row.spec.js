import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/**
 * The programme page of the dashboard menu (TD-06 §6, was "Агенда").
 *
 * <p>QA 19.12.2026: on production every item showed "—" for its time, a raw
 * "agenda.visibility.PUBLIC", and no title. Since TD-06 the page only shows
 * what the invitation holds: nothing is added, changed or deleted here —
 * "Уреди во поканата" opens the editor at the programme.
 */

const USER_ID = '11111111-1111-1111-1111-111111111111'
const EVENT_ID = '8924484d-ff82-43f2-b8e2-405813312db9'

const ITEM = {
  id: '9f55b694-4558-4d3e-b506-50553caacdd7', eventId: EVENT_ID, type: 'CHURCH',
  time: '14:00', description: '', location: null, visibility: 'PUBLIC',
}
const EVENT = {
  id: EVENT_ID, name: 'Ана & Марко', categoryType: 'WEDDING', status: 'DRAFT', lang: 'mk',
  invitation: { invitationName: 'invitations/coastal-breeze' },
}

const json = (route, body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })

test('the programme shows its time, a translated visibility and a title, with no way to change it here', async ({ page }) => {
  const writes = []
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route('**/v1/api/**', (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (request.method() !== 'GET') writes.push(`${request.method()} ${path}`)
    if (path.endsWith('/agendas')) return json(route, [ITEM])
    if (path.endsWith(`/events/${EVENT_ID}`)) return json(route, EVENT)
    if (path.endsWith('/events/workspace')) return json(route, [])
    return json(route, { success: true, data: null })
  })
  await signIn(page, { userId: USER_ID, eventId: EVENT_ID, roles: ['USER'] })
  await page.goto('/mk/dashboard/events/agenda')

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Програма')
  const row = page.getByTestId('agenda-row').first()
  await expect(row).toContainText('14:00')
  await expect(row).toContainText('Сите')
  await expect(row).not.toContainText('agenda.visibility')
  await expect(row.locator('.item-title')).toHaveText('Црква')

  // Read only: no add, edit or delete anywhere on the page.
  const main = page.getByTestId('preview-agendaList')
  await expect(main.getByRole('button', { name: /Избриши|Уреди ставка|Додади/ })).toHaveCount(0)
  await expect(row.getByRole('button')).toHaveCount(0)

  const edit = main.getByTestId('edit-in-invitation')
  await expect(edit).toHaveText('Уреди во поканата')
  await expect(edit).toHaveAttribute('href', `/mk/invitations/coastal-breeze?edit=true&eventId=${EVENT_ID}&section=agendaList`)
  expect(writes).toEqual([])
})
