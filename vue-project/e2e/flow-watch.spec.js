/* global Buffer */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** AG-129: a failure can be traced by what the person reads out, and the new way can be stopped for one agency. */
const OWNER = '11111111-1111-1111-1111-111111111111'
const AGENCY = '22222222-2222-2222-2222-222222222222'
const EVENT = 'aaaaaaaa-0000-0000-0000-000000000001'
const json = (body, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })
const ok = (data) => json({ success: true, message: null, data })

async function open(page, roles, answers) {
  await page.addInitScript(() => {
    localStorage.setItem('cookie_consent', 'declined')
    localStorage.setItem('cookie_consent_version', '2')
  })
  await page.route('**/v1/api/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^.*\/v1\/api/, '')
    for (const [end, answer] of Object.entries(answers)) if (path.endsWith(end)) return answer(route)
    if (path === '/me/privileges') return route.fulfill(ok([{ type: 'AGENCY', owner: true, privileges: ['agency:dashboard', 'agency:events'] }]))
    if (path === `/events/${EVENT}`) return route.fulfill(json({ id: EVENT, name: 'Отворање', categoryType: 'CORPORATE', status: 'ACTIVE', date: '2099-10-03', invitation: null }))
    if (path === `/events/${EVENT}/my-access`) return route.fulfill(json({ canEditInvitation: true, scopes: ['event:read', 'event:write', 'guests:read', 'guests:write'] }))
    if (path === '/events') return route.fulfill(json([{ id: EVENT, name: 'Отворање', categoryType: 'CORPORATE', status: 'ACTIVE' }]))
    if (path.endsWith('/planning')) return route.fulfill(ok({ state: 'ACTIVE', used: 1, limit: 5, tier: 'AGENCY', mayManage: true, mayArchive: false }))
    if (path.endsWith('/page/households')) return route.fulfill(ok({ content: [], page: 0, size: 50, totalElements: 0, totalPages: 0, totalEntries: 0, matches: 0, totals: { total: 0, confirmed: 0, pending: 0, declined: 0 } }))
    if (path.endsWith('/event-tables')) return route.fulfill(json([]))
    if (path === '/analytics/agency/events') return route.fulfill(ok({ viewer: 'OWNER', available: 0, riskWindowDays: 30, rows: [], organizers: [] }))
    return route.fulfill(ok(null))
  })
  await signIn(page, { userId: OWNER, eventId: EVENT, lang: 'mk', roles })
}

for (const width of [360, 1280]) {
  test(`the administrator sees the steps and stops one agency (${width})`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 })
    let on = true
    await open(page, ['ADMIN'], {
      '/admin/flow': (route) => route.fulfill(ok({
        days: 7, version: '83eff57', eventsCreated: 4, importsDone: 3,
        steps: [{ step: 'GUEST_IMPORT', problems: 5, faults: 3 }],
        latest: [{ reference: 'K7PM3XQ9', step: 'GUEST_IMPORT', code: 'INTERNAL_SERVER_ERROR', status: 500, version: '83eff57', agency: 'Ивена', occurredAt: '2026-12-31T08:00:00Z' }],
        overQuota: [{ orgId: AGENCY, agency: 'Ивена', used: 3, limit: 1 }],
      })),
      [`/admin/flow/agencies/${AGENCY}`]: (route) => {
        if (route.request().method() === 'PUT') on = route.request().postDataJSON().on
        return route.fulfill(ok({ on }))
      },
      [`/risk-window/${AGENCY}`]: (route) => route.fulfill(ok({ orgId: AGENCY, name: 'Ивена', riskWindowDays: 30, isDefault: true })),
    })
    await page.goto(`/mk/admin/settings?orgId=${AGENCY}`)

    const panel = page.getByTestId('flow-panel')
    await expect(panel.getByTestId('flow-GUEST_IMPORT')).toContainText('од нив наши грешки: 3')
    await expect(panel.getByTestId('flow-problem')).toContainText('K7PM3XQ9')
    await expect(panel).toContainText('Ивена: 3 активни, пакетот дозволува 1')
    await expect(page.getByTestId('planning-on')).toBeChecked()
    await page.getByTestId('planning-on').click()
    await expect(page.getByTestId('planning-on')).not.toBeChecked()
    expect(on).toBe(false)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await page.screenshot({ path: info.outputPath('flow.png'), fullPage: true })
  })
}

test('a stopped agency starts with an invitation, and is told why', async ({ page }) => {
  await open(page, ['AGENCY', 'USER'], { '/crm/agency/planning-flow': (route) => route.fulfill(ok({ on: false })) })
  await page.goto('/mk/agency/events')
  await page.getByTestId('new-event').click()
  await expect(page.getByTestId('nae-paused')).toContainText('Постојните настани и гости остануваат достапни')
  await expect(page.locator('input[name="nae-kind"]')).toHaveCount(1)
  await expect(page.locator('input[name="nae-kind"][value="INVITE"]')).toBeChecked()
})

test('an import that broke on our side shows its reference', async ({ page }) => {
  const guest = { rowNumber: 2, name: 'Ана', email: '', phone: '', tableName: '', child: null, householdName: '', companions: 0, reply: null, status: 'NEW', issues: [] }
  await open(page, ['AGENCY', 'USER'], {
    '/guests/import/preview': (route) => route.fulfill(ok({ rows: [guest], newCount: 1, existingCount: 0, errorCount: 0, hasName: true, columns: [{ index: 0, header: 'Име', field: 'NAME', sample: 'Ана' }] })),
    '/guests/import/confirm': (route) => route.fulfill(json({ success: false, message: 'x', data: { status: 500, errorCode: 'INTERNAL_SERVER_ERROR', reference: 'K7PM3XQ9' } }, 500)),
  })
  await page.goto('/mk/dashboard/events/guests')
  await page.getByTestId('guests-empty-import').click()
  await page.getByTestId('import-file').setInputFiles({ name: 'gosti.csv', mimeType: 'text/csv', buffer: Buffer.from('x') })
  await page.getByTestId('import-confirm').click()
  await expect(page.getByTestId('import-error')).toContainText('Референца за поддршка: K7PM3XQ9')
})

test('an account without an agency gets something to ask with', async ({ page }) => {
  let sent = null
  await open(page, ['USER'], { '/flow/sign-in-problem': (route) => { sent = route.request().postDataJSON(); return route.fulfill(ok('Q9XM3PK7')) } })
  await page.goto('/mk/agency/dashboard')
  await expect(page.getByTestId('no-access-reference')).toContainText('Q9XM3PK7')
  expect(sent).toEqual({ code: 'NO_AGENCY_ACCESS' })
})
