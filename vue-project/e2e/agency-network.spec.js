/* global Buffer */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/**
 * AG-128: a slow or broken connection. Reading, nothing there and could not be
 * read are three different things on the screen, and pressing again after a
 * lost answer is the same import, not a second one.
 */
const OWNER = '11111111-1111-1111-1111-111111111111'
const EVENT = 'aaaaaaaa-0000-0000-0000-000000000001'
const LISTS = [
  { page: 'events', api: 'events', none: 'Нема настани за избраните филтри.' },
  { page: 'tasks', api: 'tasks', none: 'Нема задачи за избраните филтри.' },
  { page: 'calendar?view=week', api: 'calendar', none: 'Нема ништо закажано во овие 7 дена.' },
]
const EMPTY = { viewer: 'OWNER', available: 0, riskWindowDays: 30, rows: [], organizers: [], tasks: [], team: [], events: [], entries: [], today: '2099-06-10', zone: 'Europe/Skopje' }
const json = (body, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })
const ok = (data) => json({ success: true, message: null, data })

async function open(page, answers) {
  await page.addInitScript(() => {
    localStorage.setItem('cookie_consent', 'declined')
    localStorage.setItem('cookie_consent_version', '2')
  })
  await page.route('**/v1/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^.*\/v1\/api/, '')
    for (const [end, answer] of Object.entries(answers)) if (path.endsWith(end)) return answer(route)
    if (path === '/me/privileges') return route.fulfill(ok([{ type: 'AGENCY', owner: true, privileges: ['dashboard', 'events', 'tasks', 'calendar'].map((one) => `agency:${one}`) }]))
    if (path === `/events/${EVENT}`) return route.fulfill(json({ id: EVENT, name: 'Отворање', categoryType: 'CORPORATE', status: 'ACTIVE', date: '2099-10-03', invitation: null }))
    if (path === `/events/${EVENT}/my-access`) return route.fulfill(json({ canEditInvitation: true, scopes: ['event:read', 'event:write', 'guests:read', 'guests:write'] }))
    if (path === '/events') return route.fulfill(json([{ id: EVENT, name: 'Отворање', categoryType: 'CORPORATE', status: 'ACTIVE' }]))
    if (path.endsWith('/planning')) return route.fulfill(ok({ state: 'ACTIVE', used: 1, limit: 5, tier: 'AGENCY', mayManage: true, mayArchive: false }))
    if (path.endsWith('/page/households')) return route.fulfill(ok({ content: [], page: 0, size: 50, totalElements: 0, totalPages: 0, totalEntries: 0, matches: 0, totals: { total: 0, confirmed: 0, pending: 0, declined: 0 } }))
    if (path.endsWith('/event-tables')) return route.fulfill(json([]))
    return route.fulfill(ok(null))
  })
  await signIn(page, { userId: OWNER, eventId: EVENT, lang: 'mk', roles: ['AGENCY', 'USER'] })
}

for (const list of LISTS) {
  test(`${list.api}: reading, broken off, then empty`, async ({ page }) => {
    let release
    const held = new Promise((resolve) => { release = resolve })
    // More than one part of the screen may ask for the same list.
    let back = false
    await open(page, {
      [`/analytics/agency/${list.api}`]: async (route) => {
        if (back) return route.fulfill(ok(EMPTY))
        await held
        return route.abort('connectionreset')
      },
    })
    await page.goto(`/mk/agency/${list.page}`)
    const main = page.locator('main').first()

    await expect(main.getByText('Се обработува…')).toBeVisible()
    await expect(main.getByText(list.none)).toHaveCount(0)
    release()

    const alert = main.getByRole('alert')
    await expect(alert).toBeVisible()
    await expect(main.getByText('Се обработува…')).toHaveCount(0)
    await expect(main.getByText(list.none)).toHaveCount(0)

    back = true
    await alert.getByRole('button', { name: 'Обиди се повторно' }).click()
    await expect(main.getByText(list.none).first()).toBeVisible()
    await expect(main.getByRole('alert')).toHaveCount(0)
  })
}

test('a slow old answer does not replace the newest filter\'s', async ({ page }) => {
  const row = (name) => ({ eventId: EVENT, name, categoryType: 'WEDDING', status: 'ACTIVE', date: '2099-10-03', daysUntil: 90, tasksTotal: 0, tasksDone: 0, overdueTasks: 0, guestCount: 0, confirmedCount: 0, declinedCount: 0, awaitingCount: 0, vendorsAwaiting: 0 })
  let release
  const held = new Promise((resolve) => { release = resolve })
  await open(page, {
    '/analytics/agency/events': async (route) => {
      const newest = new URL(route.request().url()).searchParams.get('status') === 'DRAFT'
      if (!newest) await held
      return route.fulfill(ok({ ...EMPTY, available: 2, rows: [row(newest ? 'Нов одговор' : 'Стар одговор')] }))
    },
  })
  await page.goto('/mk/agency/events')
  await page.locator('main select').filter({ has: page.locator('option[value="DRAFT"]') }).selectOption('DRAFT')
  await expect(page.locator('main').getByText('Нов одговор').first()).toBeVisible()
  const late = page.waitForResponse((response) => response.url().includes('/analytics/agency/events'))
  release()
  await late
  await page.waitForTimeout(300)
  await expect(page.locator('main').getByText('Стар одговор')).toHaveCount(0)
})

test('an import whose answer was lost is sent again as the same import', async ({ page }) => {
  const ids = []
  const guest = { rowNumber: 2, name: 'Ана Петрова', email: '', phone: '070111222', tableName: '', child: null, householdName: '', companions: 0, reply: null, status: 'NEW', issues: [] }
  await open(page, {
    '/guests/import/preview': (route) => route.fulfill(ok({ rows: [guest], newCount: 1, existingCount: 0, errorCount: 0, hasName: true, columns: [{ index: 0, header: 'Име', field: 'NAME', sample: 'Ана' }] })),
    '/guests/import/confirm': (route) => {
      ids.push(route.request().postData().match(/name="importId"\s+(\S+)/)?.[1])
      return ids.length === 1 ? route.abort('connectionreset') : route.fulfill(ok({ created: 1, filled: 0, unchanged: 0, rejected: 0, skipped: 0 }))
    },
  })
  await page.goto('/mk/dashboard/events/guests')
  await page.getByTestId('guests-empty-import').click()
  await page.getByTestId('import-file').setInputFiles({ name: 'gosti.csv', mimeType: 'text/csv', buffer: Buffer.from('x') })
  await page.getByTestId('import-confirm').click()
  await expect(page.getByTestId('import-error')).toContainText('гостите нема да се додадат двапати')
  await page.getByTestId('import-confirm').click()
  await expect(page.getByTestId('import-error')).toHaveCount(0)
  expect(ids).toHaveLength(2)
  expect(ids[0]).toBeTruthy()
  expect(ids[1]).toBe(ids[0])
})
