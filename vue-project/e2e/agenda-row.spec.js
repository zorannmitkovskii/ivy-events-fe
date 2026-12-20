import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/**
 * The agenda list as the server returns it (QA 19.12.2026).
 *
 * <p>On production every item showed "—" for its time, a raw
 * "agenda.visibility.PUBLIC", and no title; one click deleted an item.
 */

const USER_ID = '11111111-1111-1111-1111-111111111111'
const EVENT_ID = '8924484d-ff82-43f2-b8e2-405813312db9'

const ITEM = {
  id: '9f55b694-4558-4d3e-b506-50553caacdd7', eventId: EVENT_ID, type: 'CHURCH',
  time: '14:00', description: '', location: null, visibility: 'PUBLIC',
}

test('an agenda item shows its time, a translated visibility and a title, and asks before deleting', async ({ page }) => {
  let deleted = false
  await page.route('**/v1/api/**', (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (request.method() === 'DELETE') {
      deleted = true
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{"success":true,"data":null}' })
    }
    if (path.endsWith('/agendas')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([ITEM]) })
    if (path.endsWith('/events/workspace')) return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{"success":true,"data":null}' })
  })
  await signIn(page, { userId: USER_ID, eventId: EVENT_ID, roles: ['USER'] })
  await page.goto('/mk/dashboard/events/agenda')

  const row = page.locator('tbody tr').first()
  await expect(row).toContainText('14:00')
  await expect(row).toContainText('Сите')
  await expect(row).not.toContainText('agenda.visibility')
  await expect(row.locator('.item-title')).toHaveText('Црква')

  page.once('dialog', (d) => d.dismiss())
  await row.getByRole('button', { name: 'Избриши' }).click()
  await page.waitForTimeout(300)
  expect(deleted).toBe(false)

  page.once('dialog', (d) => d.accept())
  await row.getByRole('button', { name: 'Избриши' }).click()
  await expect.poll(() => deleted).toBe(true)
})
