import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/**
 * The admin's designs: one that is switched off stays in this list, so it can
 * be switched on again. The list used to hold only the active ones.
 */

const ADMIN = '11111111-1111-1111-1111-111111111111'
const row = (id, name, active) => ({ id, name, path: `invitations/${id}`, eventCategory: 'WEDDING', active, thumbnailImage: null })

async function stubApi(page, { failUpdate = false } = {}) {
  const list = [row('ohrid', 'Ohrid', true), row('boho', 'Boho', false)]
  const updates = []
  await page.route('**/v1/api/**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace('/v1/api', '')
    const reply = (data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) })
    if (path === '/invitation-templates/all') return reply(list)
    if (path.startsWith('/invitation-templates/') && request.method() === 'PUT') {
      updates.push({ path, body: request.postData() || '' })
      return failUpdate ? reply({ message: 'no' }, 500) : reply({})
    }
    if (path === '/me/privileges') return reply([])
    return reply(null)
  })
  return updates
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await signIn(page, { userId: ADMIN, eventId: 'none', lang: 'en', roles: ['ADMIN', 'USER'] })
})

test('a design is switched off and on again from the list', async ({ page }) => {
  const updates = await stubApi(page)
  await page.goto('/en/admin/invitation-templates')

  const ohrid = page.locator('tbody tr', { hasText: 'Ohrid' }).getByRole('switch')
  await expect(page.locator('tbody tr', { hasText: 'Boho' }).getByRole('switch')).toHaveAttribute('aria-checked', 'false')
  await expect(ohrid).toHaveAttribute('aria-checked', 'true')

  await ohrid.click()
  await expect(ohrid).toHaveAttribute('aria-checked', 'false')
  await ohrid.click()
  await expect(ohrid).toHaveAttribute('aria-checked', 'true')

  expect(updates.map((u) => u.path)).toEqual(['/invitation-templates/ohrid', '/invitation-templates/ohrid'])
  expect(updates[0].body).toMatch(/name="active"\s+false/)
  expect(updates[1].body).toMatch(/name="active"\s+true/)
})

test('a switch the server refuses goes back and says so', async ({ page }) => {
  await stubApi(page, { failUpdate: true })
  await page.goto('/en/admin/invitation-templates')

  const ohrid = page.locator('tbody tr', { hasText: 'Ohrid' }).getByRole('switch')
  await ohrid.click()
  await expect(page.getByRole('alert').filter({ hasText: 'Ohrid' })).toBeVisible()
  await expect(ohrid).toHaveAttribute('aria-checked', 'true')
})
