/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** Records past their term go only after a look, and the agency changes hands only when accepted (AG-123, AG-124). */
const ME = '11111111-1111-1111-1111-111111111111'
const shot = async (page, name) => { if (process.env.SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }) } }
const SURVEY = { activeEvents: 2, clientsEvents: 1, openRequests: 0, clients: 5, documents: 3, contracts: 1, owedByClients: [{ currency: 'EUR', amount: 100 }], owedToVendors: [], paidServices: 1, plan: null, open: true }

async function open(page, { roles, width = 1280 }, answers) {
  const writes = []
  await page.setViewportSize({ width, height: 900 })
  await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
  await page.route('**/v1/api/**', (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname.replace('/v1/api', '')
    const ok = (data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data }) })
    if (request.method() !== 'GET') writes.push({ path, body: request.postDataJSON() })
    const answer = answers(path, request.method(), request, writes)
    if (answer?.zip) return route.fulfill({ status: 200, contentType: 'application/zip', body: 'PK' })
    if (answer !== undefined) return ok(answer)
    if (path === '/me/privileges') return ok([{ type: 'AGENCY', owner: roles.includes('AGENCY'), privileges: ['agency:settings', 'agency:team'] }])
    if (path === '/analytics/agency/home') return ok({ range: 7, currency: 'MKD', kpis: { activeEvents: 0, activeEventsSoon: 0, overdueTasks: 0, myOverdueTasks: 0, awaitingRsvp: 0, vendorsAwaiting: 0, vendorsAwaitingEvents: 0 }, events: [], attention: [], deadlines: [], vendorDecisions: [], budget: null, viewer: roles.includes('AGENCY') ? 'OWNER' : 'MEMBER', today: '2026-12-31', rangeDays: 7, riskWindowDays: 30, team: { members: [{ id: ME, name: 'Ана' }, { id: 'm', name: 'Марко' }] } })
    return ok([])
  })
  await signIn(page, { userId: ME, roles, packages: [] })
  return writes
}

for (const width of [1280, 375]) {
  test(`a term is confirmed after a look, and only the shown rows go (${width})`, async ({ page }) => {
    let months = null
    const writes = await open(page, { roles: ['AGENCY', 'USER'], width }, (path, method, request) => {
      if (path.endsWith('/retention/LOST_REQUEST') && method === 'PUT') months = request.postDataJSON().months
      if (path.endsWith('/preview')) return { kind: 'LOST_REQUEST', months: 24, before: '2024-12-31', due: [{ id: 'l1', name: 'Старо барање', about: 'Веб', date: '2024-01-05', reason: null }], kept: [{ id: 'l2', name: 'Со пари', date: '2024-02-05', reason: 'MONEY' }] }
      if (path.endsWith('/clean')) return { removed: 1 }
      if (path.includes('/data/retention')) return [{ kind: 'LOST_REQUEST', months, confirmedBy: 'Ана', confirmedAt: '2026-12-31T10:00:00Z' }, { kind: 'EVENT_DOCUMENT', months: null }, { kind: 'QUOTE_REQUEST', months: null }]
      if (path.endsWith('/file')) return { zip: true }
      if (path.endsWith('/data/exports')) return [{ id: 'x', requestedBy: 'Ана', sections: ['CLIENTS', 'EVENTS'], createdAt: '2026-12-31T10:00:00Z', expiresAt: '2027-01-07T10:00:00Z', open: true }]
    })
    await page.goto('/mk/agency/settings?tab=data')
    const row = page.getByTestId('keep-LOST_REQUEST')
    await row.getByRole('button', { name: 'Прегледај' }).click()
    await expect(row).toContainText('има внесени или неплатени износи')
    await expect(row.getByRole('button', { name: /Избриши/ })).toHaveCount(0)
    expect(writes).toHaveLength(0)
    await row.getByRole('button', { name: 'Потврди рок' }).click()
    await shot(page, `agency-data-${width}`)
    await row.getByRole('button', { name: /Избриши/ }).click()
    await page.getByRole('dialog').getByRole('button', { name: /Избриши/ }).click()
    await expect(page.getByText('Избришани: 1')).toBeVisible()
    expect(writes.at(-1).body).toEqual({ ids: ['l1'] })
    const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Преземи' }).click()])
    expect(file.suggestedFilename()).toBe('agency-data.zip')
  })

  test(`the owner offers the agency and asks for closing (${width})`, async ({ page }) => {
    let offer = null
    let request = null
    const writes = await open(page, { roles: ['AGENCY', 'USER'], width }, (path, method) => {
      if (path === '/crm/agency/transfer' && method === 'POST') offer = { id: 't', agency: 'Бела', from: 'Ана', to: 'Марко', expiresAt: '2027-01-14T10:00:00Z', mine: false }
      if (path === '/crm/agency/transfer') return offer
      if (path === '/crm/agency/closing' && method === 'POST') request = { id: 'c', status: 'OPEN', needsReview: true, createdAt: '2026-12-31T10:00:00Z' }
      if (path === '/crm/agency/closing') return { survey: SURVEY, request }
    })
    await page.goto('/mk/agency/settings?tab=owner')
    const transfer = page.getByTestId('agency-transfer')
    await expect(transfer.locator('option')).toHaveText(['Изберете', 'Марко'])
    await transfer.locator('select').selectOption('m')
    await transfer.getByRole('button', { name: 'Понуди сопственост' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Понуди сопственост' }).click()
    await expect(transfer).toContainText('Чека одговор од Марко')
    expect(writes.at(-1).body).toEqual({ to: 'm' })
    const closing = page.getByTestId('agency-closing')
    await closing.getByRole('button', { name: 'Побарај затворање' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Побарај затворање' }).click()
    await expect(closing).toContainText('е на преглед')
    await shot(page, `agency-owner-${width}`)
  })
}

test('the member asked sees the offer and may decline', async ({ page }) => {
  const writes = await open(page, { roles: ['AGENCY_MEMBER', 'USER'] }, (path) => {
    if (path === '/crm/agency/transfer') return { id: 't', agency: 'Бела', from: 'Ана', to: 'Марко', expiresAt: '2027-01-14T10:00:00Z', mine: true }
  })
  await page.goto('/mk/agency/dashboard')
  const card = page.getByTestId('transfer-offer')
  await expect(card).toContainText('Ана ви ја нуди агенцијата')
  await shot(page, 'agency-offer')
  await card.getByRole('button', { name: 'Одбиј' }).click()
  await expect(card).toHaveCount(0)
  expect(writes.map((one) => one.path)).toContain('/crm/agency/transfer/decline')
})

test('an administrator closes an agency with open work only after a review', async ({ page }) => {
  const writes = await open(page, { roles: ['ADMIN', 'USER'] }, (path) => {
    if (path === '/admin/agency-closings') return [{ id: 'c', agencyId: 'a', agency: 'Бела', reason: 'Престануваме', needsReview: true, status: 'OPEN', survey: SURVEY }]
    if (path.startsWith('/admin/agency-closings/')) return []
    if (path === '/admin/agencies/registry/page') return { content: [], page: 0, size: 50, totalElements: 0, totalPages: 0, counts: { pending: 0, active: 0, suspended: 0, rejected: 0 } }
  })
  await page.goto('/mk/admin/organizers')
  const box = page.getByTestId('agency-closings')
  const close = box.getByRole('button', { name: 'Затвори ја агенцијата' })
  await expect(close).toBeDisabled()
  await box.getByRole('checkbox').check()
  await shot(page, 'agency-closings')
  await close.click()
  await page.getByRole('dialog').getByRole('button', { name: 'Затвори ја агенцијата' }).click()
  await expect(box).toHaveCount(0)
  expect(writes.at(-1)).toMatchObject({ path: '/admin/agency-closings/c/close', body: { reviewed: true } })
})
