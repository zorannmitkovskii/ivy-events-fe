import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** The door for an agency without an invitation: who is in is said, and reception issues no codes (AG-28). */
const USER = '11111111-1111-1111-1111-111111111111'
const EVENT = '8924484d-ff82-43f2-b8e2-405813312db9'

async function open(page, width, address, answer) {
  await page.setViewportSize({ width, height: 900 })
  await page.addInitScript(() => {
    localStorage.setItem('cookie_consent', 'declined')
    localStorage.setItem('cookie_consent_version', '2')
  })
  await page.route('**/v1/api/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace('/v1/api', '')
    const own = answer(path, route.request())
    if (Number.isInteger(own?.status)) return route.fulfill({ contentType: 'application/json', body: '{"success":false}', ...own })
    const body = path.endsWith('/event-tables') || path.endsWith('/events/workspace') ? own : { success: true, data: own ?? null }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
  })
  await signIn(page, { userId: USER, eventId: EVENT, roles: ['AGENCY_MEMBER', 'USER'] })
  await page.goto(address)
}
const base = (path) => {
  if (path === '/me/privileges') return [{ type: 'AGENCY', owner: false, privileges: ['agency:dashboard'] }]
  if (path === '/events/workspace') return [{ id: EVENT, name: 'Гала вечер', status: 'ACTIVE', scopes: ['event:read', 'guests:read', 'guests:export', 'checkin:write'] }]
  if (path === '/event-tables') return []
  return null
}

for (const width of [360, 1280]) {
  test(`reception finds a guest from a file by name; a code shown twice is already in (${width})`, async ({ page }) => {
    let sent
    let scans = 0
    await open(page, width, '/mk/dashboard/events/check-in', (path, request) => {
      if (path === '/guests') return [{ id: 'g-1', name: 'Ана од список', numOfGuests: 1, checkInStatus: false }, { id: 'g-2', name: 'Борис', numOfGuests: 1, checkInStatus: true }]
      if (path.endsWith('/check-in/summary')) return { arrivedPeople: 1, expectedPeople: 2, arrivedGuests: 1, totalGuests: 2 }
      if (path.endsWith('/credentials')) return { status: 403 }
      if (path.endsWith('/check-in/arrivals')) { sent = request.postDataJSON().arrivals; return [] }
      if (path.endsWith('/check-in/scan')) return { outcome: 'VALID', credentialId: 'c-1', guests: [{ guestId: 'g-1', name: 'Ана од список', partySize: 1, alreadyArrived: scans++ ? 1 : 0, tableNumber: 'Маса 4' }] }
      return base(path)
    })
    const ana = page.locator('.roster li', { hasText: 'Ана од список' })
    await expect(page.locator('.roster li', { hasText: 'Борис' })).toContainText('веќе внатре')
    await expect(page.getByText('Кодови за влез')).toHaveCount(0)

    await page.locator('#scan-token').fill('IVY-1')
    await page.locator('#scan-token').press('Enter')
    await page.getByRole('button', { name: 'Означи ги пристигнатите (1)' }).click()
    await expect(ana).toContainText('веќе внатре')
    expect(sent).toMatchObject([{ guestId: 'g-1', arrivedCount: 1, credentialId: 'c-1' }])

    await page.locator('#scan-token').fill('IVY-1')
    await page.locator('#scan-token').press('Enter')
    await expect(page.getByRole('alert')).toContainText('веќе евидентирани')
    await expect(page.getByRole('button', { name: /Означи ги пристигнатите/ })).toBeDisabled()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })
}

test('a guest marked on another device first, and a device that never took the list', async ({ page }) => {
  await open(page, 360, '/mk/dashboard/events/check-in', (path) => {
    if (path === '/guests') return [{ id: 'g-1', name: 'Ана', numOfGuests: 1, checkInStatus: false }]
    if (path.endsWith('/check-in/arrivals')) return [{ replayed: true, clientActionId: 'other/1', arrivedCount: 1, arrivedAt: '2026-12-31T18:02:00Z' }]
    return base(path)
  })
  await expect(page.getByTestId('offline-ready')).toContainText('Подготвено за работа без интернет')
  await page.getByRole('button', { name: 'Пристигна', exact: true }).click()
  await expect(page.getByTestId('conflicts')).toContainText('Веќе е внатре од')

  await page.evaluate(() => new Promise((done) => { const gone = indexedDB.deleteDatabase('ivy-checkin'); gone.onsuccess = done; gone.onblocked = done }))
  await page.route('**/v1/api/guests**', (route) => route.abort())
  await page.reload()
  await expect(page.getByTestId('offline-ready')).toContainText('Не е подготвено')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('the spreadsheet comes with the paid plan, and without it that is said', async ({ page }) => {
  let paid = false
  await open(page, 1280, '/mk/dashboard/events/guests', (path) => {
    if (path === '/guests/export.xlsx') return paid ? { status: 200, contentType: 'application/octet-stream', body: 'x' } : { status: 403 }
    if (path.endsWith('/guests/page/households')) return { content: [{ id: 'g-1', name: 'Ана' }], page: 0, size: 50, totalElements: 1, totalPages: 1, totalEntries: 1, matches: 1, totals: { total: 1, confirmed: 0, pending: 1, declined: 0 } }
    return base(path)
  })
  await page.getByTestId('guests-excel').click()
  await expect(page.getByText('Извозот во Excel е дел од платениот агенциски пакет.')).toBeVisible()
  paid = true
  const file = page.waitForEvent('download')
  await page.getByTestId('guests-excel').click()
  expect((await file).suggestedFilename()).toBe('guests.xlsx')
})
