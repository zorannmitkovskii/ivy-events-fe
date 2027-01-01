/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** AUI-01: what waits for the administrator, with 0, 1 and 25 cases; every number opens a list just as long. */
const ANALYTICS = {
  totals: { eventCount: 76, guestCount: 0, childCount: 0, invitedCount: 0, confirmedCount: 0, respondedCount: 0, responseRate: null, overdueTaskCount: 0 },
  statusBreakdown: { DRAFT: 5, PENDING: 2, ACTIVE: 69 }, upcoming: { next30: 4, next60: 9, next90: 14 },
  monthly: [{ month: '2027-01', count: 6 }, { month: '2027-02', count: 9 }], attention: { total: 0, limit: 25, items: [] }, definitions: {},
}
const many = (n, make) => Array.from({ length: n }, (_, i) => make(i + 1))

async function open(page, n, { broken = '', privileges = null } = {}) {
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route('**/v1/api/**', (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname.replace('/v1/api', '')
    const wrapped = (data) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ success: true, data }) })
    if (broken && path.includes(broken)) return route.fulfill({ status: 500, contentType: 'application/json', body: '{"success":false}' })
    if (path === '/analytics/admin') return wrapped(ANALYTICS)
    if (path === '/admin/payments/awaiting-confirmation') {
      const rows = url.searchParams.get('provider') ? [] : many(n, (i) => ({ id: `p-${i}`, reference: `IVY-${i}`, amount: 2999, currency: 'MKD', packageTypes: ['WEDDING_BASIC'], status: 'PENDING', ageMinutes: 90, createdAt: '2027-01-01T10:00:00Z', reason: 'NO_BANK_RESPONSE' }))
      return wrapped({ content: rows.slice(0, Number(url.searchParams.get('size'))), totalElements: rows.length })
    }
    if (path === '/vendor-portal/application/queue') return wrapped(many(n, (i) => ({ id: `v-${i}`, name: `Фотограф ${i}`, type: 'PHOTOGRAPHER', completeness: 90, hasOwner: true, fields: [], values: {} })))
    if (path === '/admin/mail-outbox') return wrapped({ counts: { PENDING: 0, FAILED: n, SENT: 5, SKIPPED: 0 }, failed: many(n, (i) => ({ id: `m-${i}`, kind: 'GUEST_MAIL', to: `g${i}@example.com`, attempts: 5, createdAt: '2027-01-01T10:00:00Z' })) })
    if (path === '/admin/agencies/registry/page') return wrapped({ content: [], totalElements: 0, totalPages: 0, counts: { pending: 0, active: 1, suspended: 0, rejected: 0 } })
    if (path.endsWith('/drafts')) return wrapped([])
    return wrapped(null)
  })
  await signIn(page, { userId: '11111111-1111-1111-1111-111111111111', eventId: 'none', lang: 'mk', roles: ['ADMIN', 'USER'] })
  if (privileges) await page.route('**/v1/api/me/privileges', (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ success: true, data: [{ type: 'ADMIN', owner: false, privileges }] }) }))
  await page.goto('/mk/admin/dashboard')
  await expect(page.locator('.stat-card').first()).toBeVisible()
  await expect(page.getByTestId('attention-today')).toBeVisible()
}
const shot = (page, name) => (process.env.SHOTS ? page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }) : null)

for (const n of [0, 1, 25]) {
  test(`${n} cases: seen first, and every number opens as many rows`, async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 })
    await open(page, n)
    const box = page.getByTestId('attention-today')
    if (!n) await expect(box).toContainText('Нема отворени случаи')
    await expect(page.getByTestId('scope')).toHaveText('Опфат: цела платформа · сите датуми · Сите типови')
    await expect(box).toBeInViewport({ ratio: 1 })
    await expect(page.locator('.stat-card .figure').first()).toBeInViewport({ ratio: 1 })
    await shot(page, `pregled-${n}`)
    if (!n) return expect(box.getByRole('link')).toHaveCount(0)
    await expect(box.getByRole('link')).toHaveCount(3)
    for (const [key, rows] of [['payments', '[data-testid=awaiting-table] tbody tr'], ['vendors', '.applications > li'], ['mail', '.table-wrap tbody tr']]) {
      const link = page.getByTestId(`attention-${key}`).getByRole('link')
      await expect(link.locator('b')).toHaveText(String(n))
      await link.click()
      await expect(page.locator(rows)).toHaveCount(n)
      await page.goBack()
      await expect(box).toBeVisible()
    }
  })
}

test('on a phone the rows are under each other, and nothing is wider than the screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page, 25)
  const boxes = await page.getByTestId('attention-today').getByRole('link').evaluateAll((links) => links.map((a) => { const r = a.getBoundingClientRect(); return [r.left, r.top, r.height] }))
  expect(new Set(boxes.map(([left]) => left)).size).toBe(1)
  expect(boxes[1][1]).toBeGreaterThanOrEqual(boxes[0][1] + boxes[0][2])
  for (const [, , height] of boxes) expect(height).toBeGreaterThanOrEqual(52)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  await shot(page, 'pregled-390')
})

test('one that does not answer says so and can be asked again; a period does not hide the cases', async ({ page }) => {
  await open(page, 1, { broken: '/mail-outbox' })
  const mail = page.getByTestId('attention-mail')
  await expect(mail).toContainText('Не се вчита: неуспешни пораки.')
  await expect(page.getByTestId('attention-payments').getByRole('link')).toBeVisible()
  await page.route('**/admin/mail-outbox', (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ success: true, data: { counts: { FAILED: 2 }, failed: [] } }) }))
  await mail.getByRole('button', { name: 'Обиди се повторно' }).click()
  await expect(mail).toContainText('2')
  await page.locator('.filters-fold summary').click()
  await page.locator('input[type=date]').first().fill('2027-01-01')
  await page.getByRole('button', { name: 'Примени' }).click()
  await expect(page.getByTestId('scope')).toContainText('од 01.01.2027')
  await expect(page.getByTestId('attention-payments')).toBeVisible()
  await expect(page.getByTestId('attention-today')).toContainText('Периодот погоре не ги крие')
})

test('only what this administrator may open is asked about', async ({ page }) => {
  const asked = []
  page.on('request', (r) => asked.push(r.url()))
  await open(page, 1, { privileges: ['admin:dashboard', 'admin:payments'] })
  await expect(page.getByTestId('attention-payments')).toBeVisible()
  await expect(page.getByTestId('attention-mail')).toHaveCount(0)
  expect(asked.some((url) => url.includes('mail-outbox'))).toBe(false)
})
