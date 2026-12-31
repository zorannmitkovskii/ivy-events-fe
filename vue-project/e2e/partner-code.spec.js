import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** US-10: a code gives what the screen says, and the couple see and take back what they gave. */
const EVENT = '56565656-5656-5656-5656-565656565656'
const PARTNER = '67676767-6767-6767-6767-676767676767'

async function open(page, { viewer = false } = {}) {
  const sent = []
  let invites = [
    { code: null, role: 'MEMBER', claimed: true, state: 'ACTIVE', mayEdit: false, userId: PARTNER, name: 'Марко Партнер', expiresAt: '2099-01-07T10:00:00', claimedAt: '2098-12-31T10:00:00' },
    { code: null, role: 'ADMIN', claimed: false, state: 'EXPIRED', mayEdit: true, userId: null, name: null, expiresAt: '2020-01-07T10:00:00', claimedAt: null },
  ]
  const json = (body, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route('**/v1/api/**', (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace('/v1/api', '')
    const method = request.method()
    if (path === `/events/${EVENT}`) return route.fulfill(json({ id: EVENT, name: 'Ана & Марко', categoryType: 'WEDDING', status: 'ACTIVE', date: '2099-06-12' }))
    if (path === '/events') return route.fulfill(json([{ id: EVENT, categoryType: 'WEDDING', status: 'ACTIVE' }]))
    if (path.endsWith('/add-ons')) return route.fulfill(json({ success: true, data: { packages: ['INV_PREMIUM'], hasGallery: true, onSale: [], owned: [] } }))
    if (path.startsWith(`/events/${EVENT}/invites`) && viewer) return route.fulfill(json({ success: false, message: 'Немате пристап' }, 403))
    if (path === `/events/${EVENT}/invites` && method === 'POST') {
      const body = request.postDataJSON()
      sent.push(body)
      invites = [{ code: 'ABCDEFGH2345', role: body.role, claimed: false, state: 'OPEN', mayEdit: body.preset === 'PLANNER', userId: null, name: null, expiresAt: '2099-01-07T10:00:00', claimedAt: null }, ...invites]
      return route.fulfill(json({ success: true, data: { code: 'ABCDEFGH2345', role: body.role, preset: body.preset } }))
    }
    if (path === `/events/${EVENT}/invites`) return route.fulfill(json({ success: true, data: invites }))
    if (method === 'DELETE') {
      sent.push(path)
      invites = path.includes('/collaborators/')
        ? invites.map((i) => (i.userId === PARTNER ? { ...i, state: 'REMOVED' } : i))
        : invites.filter((i) => !path.endsWith(`/${i.code}`))
      return route.fulfill(json({ success: true, data: null }))
    }
    return route.fulfill(json({ success: true, data: null }))
  })
  await signIn(page, { userId: '12121212-1212-1212-1212-121212121212', eventId: EVENT, roles: ['USER'], packages: ['INV_PREMIUM'] })
  await page.goto('/mk/dashboard/events/team')
  return sent
}

test('the couple give a viewing or an editing code, withdraw it, and take access back', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const sent = await open(page)
  const rows = page.locator('.collab-item')
  await expect(rows.nth(0)).toContainText('Марко Партнер')
  await expect(rows.nth(0)).toContainText('Член — гледа')
  await expect(rows.nth(0)).toContainText('има пристап')
  await expect(rows.nth(1)).toContainText('истечен код')

  await page.getByRole('button', { name: 'Создади код' }).click()
  expect(sent.at(-1)).toMatchObject({ role: 'MEMBER', preset: 'VIEWER' })
  await page.locator('#collab-role').selectOption('ADMIN')
  await page.getByRole('button', { name: 'Создади код' }).click()
  expect(sent.at(-1)).toMatchObject({ role: 'ADMIN', preset: 'PLANNER' })
  await expect(rows.nth(0)).toContainText('чека, важи до 7 јануари 2099')
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, fullPage: true })

  await rows.nth(0).getByRole('button', { name: 'Повлечи код' }).click()
  await page.getByRole('alertdialog').or(page.getByRole('dialog')).getByRole('button', { name: 'Повлечи код' }).click()
  await expect(page.getByText('ABCDEFGH2345')).toHaveCount(0)

  await rows.filter({ hasText: 'Марко Партнер' }).getByRole('button', { name: 'Одземи пристап' }).click()
  await page.getByRole('alertdialog').or(page.getByRole('dialog')).getByRole('button', { name: 'Одземи пристап' }).click()
  await expect(rows.filter({ hasText: 'Марко Партнер' })).toContainText('пристапот е одземен')
  expect(sent.at(-1)).toBe(`/events/${EVENT}/collaborators/${PARTNER}`)
  await expect(rows.filter({ hasText: 'Марко Партнер' }).getByRole('button')).toHaveCount(0)
})

test('somebody who may only look is told so, with no form and no codes', async ({ page }) => {
  await open(page, { viewer: true })
  await expect(page.getByTestId('collab-readonly')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Создади код' })).toHaveCount(0)
  await expect(page.locator('.collab-error')).toHaveCount(0)
})
