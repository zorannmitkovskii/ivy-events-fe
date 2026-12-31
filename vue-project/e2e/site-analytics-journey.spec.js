import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/**
 * Site traffic shows errors, the funnel and the latest visits
 * (IVY-906 follow-up), and the app reports a failed API call as an error.
 */

const ADMIN_ID = '11111111-1111-1111-1111-111111111111'
const NOW = '2026-12-19T10:00:00Z'

const REPORT = {
  period: 'THIS_MONTH', from: '2026-12-01T00:00:00Z', to: NOW, zone: 'Europe/Skopje',
  visitors: 40, pageViews: 300, clicks: 120, avgVisitMs: 90000, medianVisitMs: 60000,
  purchases: 2, revenue: 4000, currency: 'MKD', conversionRate: 5,
  topPages: [], topClicks: [], topReferrers: [],
  errors: 7, errorVisitors: 3,
  topErrors: [{ name: 'PUT /guests/{id} 500', total: 5 }],
  topErrorPages: [{ name: '/mk/dashboard/events/guests', total: 5 }],
  sources: [
    { name: 'instagram / bio / zima27', visitors: 21, designs: 15, editors: 6, signups: 3, checkouts: 2, purchases: 1, revenue: 1990 },
    { name: 'google.com', visitors: 9, designs: 4, editors: 1, signups: 0, checkouts: 0, purchases: 0, revenue: 0 },
    { name: 'test', visitors: 2, designs: 0, editors: 0, signups: 0, checkouts: 0, purchases: 0, revenue: 0 },
    { name: '', visitors: 10, designs: 2, editors: 0, signups: 0, checkouts: 0, purchases: 0, revenue: 0 },
  ],
}

const FUNNEL = {
  period: 'THIS_MONTH', from: '2026-12-01T00:00:00Z', to: NOW, zone: 'Europe/Skopje',
  steps: [
    { step: 'EVENT_CREATED', reached: 10, ofCreated: 100, ofPrevious: 100 },
    { step: 'DESIGN_CHOSEN', reached: 8, ofCreated: 80, ofPrevious: 80 },
    { step: 'GUEST_ADDED', reached: 4, ofCreated: 40, ofPrevious: 50 },
    { step: 'CHECKOUT_STARTED', reached: 2, ofCreated: 20, ofPrevious: 50 },
    { step: 'PAID', reached: 1, ofCreated: 10, ofPrevious: 50 },
  ],
}

const SESSIONS = [{
  id: 'a1b2c3d4', startedAt: NOW, lastAt: NOW, visibleMs: 60000,
  pageViews: 1, clicks: 1, errors: 1, purchased: false, entryPath: '/mk/dashboard/events/guests', source: 'test / proba',
  steps: [
    { at: NOW, type: 'PAGE_VIEW', path: '/mk/dashboard/events/guests', label: null },
    { at: NOW, type: 'CLICK', path: '/mk/dashboard/events/guests', label: 'Зачувај' },
    { at: NOW, type: 'ERROR', path: '/mk/dashboard/events/guests', label: 'PUT /guests/{id} 500' },
  ],
}]

test('the traffic page shows errors, the funnel and the latest visits', async ({ page }) => {
  await page.route('**/v1/api/**', (route) => {
    const path = new URL(route.request().url()).pathname
    const ok = (data) => route.fulfill({
      status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, message: null, data }),
    })
    if (path.endsWith('/site-analytics/stats')) return ok(REPORT)
    if (path.endsWith('/site-analytics/funnel')) return ok(FUNNEL)
    if (path.endsWith('/site-analytics/sessions')) return ok(SESSIONS)
    if (path.startsWith('/v1/api/events') || path.startsWith('/v1/api/admin/users')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    }
    return ok(null)
  })
  await signIn(page, { userId: ADMIN_ID, eventId: 'none', roles: ['ADMIN', 'USER'] })

  await page.goto('/mk/admin/site-analytics')

  const errors = page.getByTestId('traffic-errors')
  await expect(errors).toContainText('7')
  await expect(page.getByText('PUT /guests/{id} 500').first()).toBeVisible()

  const sources = page.getByTestId('traffic-sources')
  await expect(sources.locator('tbody tr')).toHaveCount(4)
  await expect(sources.locator('tbody tr').nth(2)).toContainText('Тест')
  await expect(sources.locator('tbody tr').first()).toContainText('instagram / bio / zima27')
  await expect(sources).toContainText('Директно или непознато')

  const funnel = page.getByTestId('traffic-funnel')
  await expect(funnel.locator('li')).toHaveCount(5)
  await expect(funnel).toContainText('Додаден гостин')
  await expect(funnel).toContainText('50% од претходниот чекор')

  const visits = page.getByTestId('traffic-sessions')
  await expect(visits.locator('.from')).toContainText('test / proba')
  await visits.locator('summary').first().click()
  await expect(visits.locator('.steps li')).toHaveCount(3)
  await expect(visits.locator('.step-error')).toContainText('PUT /guests/{id} 500')
})

test('a step after one nobody reached shows a dash, not "0% of the previous step"', async ({ page }) => {
  const steps = [
    { step: 'EVENT_CREATED', reached: 3, ofCreated: 100, ofPrevious: 100 },
    { step: 'DESIGN_CHOSEN', reached: 0, ofCreated: 0, ofPrevious: 0 },
    { step: 'GUEST_ADDED', reached: 0, ofCreated: 0, ofPrevious: 0 },
    { step: 'CHECKOUT_STARTED', reached: 1, ofCreated: 33.3, ofPrevious: 0 },
    { step: 'PAID', reached: 0, ofCreated: 0, ofPrevious: 0 },
  ]
  await page.route('**/v1/api/**', (route) => {
    const path = new URL(route.request().url()).pathname
    const ok = (data) => route.fulfill({
      status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, message: null, data }),
    })
    if (path.endsWith('/site-analytics/stats')) return ok(REPORT)
    if (path.endsWith('/site-analytics/funnel')) return ok({ ...FUNNEL, steps })
    if (path.endsWith('/site-analytics/sessions')) return ok([])
    if (path.startsWith('/v1/api/events') || path.startsWith('/v1/api/admin/users')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    }
    return ok(null)
  })
  await signIn(page, { userId: ADMIN_ID, eventId: 'none', roles: ['ADMIN', 'USER'] })
  await page.goto('/mk/admin/site-analytics')

  const rows = page.getByTestId('traffic-funnel').locator('li')
  await expect(rows).toHaveCount(5)
  // Design chosen: the step before reached 3, so 0% of it is a real share.
  await expect(rows.nth(1)).toContainText('0% од претходниот чекор')
  // Guest added and checkout: the step before reached nobody.
  await expect(rows.nth(2)).not.toContainText('од претходниот чекор')
  await expect(rows.nth(2).locator('.step-share')).toContainText('—')
  await expect(rows.nth(3)).not.toContainText('од претходниот чекор')
})

test('a failed save is reported as an error, with the id masked', async ({ page }) => {
  const reported = []
  await page.route('**/v1/api/**', (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (path.endsWith('/public/site-events')) {
      reported.push(...JSON.parse(request.postData() || '{}').events)
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{"success":true}' })
    }
    if (request.method() === 'PUT') {
      return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"boom"}' })
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{"success":true,"data":null}' })
  })
  await page.addInitScript(() => {
    localStorage.setItem('cookie_consent', 'accepted')
    localStorage.setItem('cookie_consent_version', '2')
  })
  await signIn(page, { userId: ADMIN_ID, eventId: '8924484d-ff82-43f2-b8e2-405813312db9', roles: ['USER'] })
  await page.goto('/mk/dashboard/events/overview')

  // The same client every page uses; a guest id in the URL.
  await page.evaluate(async () => {
    const { api } = await import('/src/services/api.js')
    await api.put('/guests/edea947b-45d1-4cf3-b1a3-663a5d5fdee5', {}).catch(() => {})
    const { flush } = await import('/src/composables/useSiteAnalytics.js')
    flush()
  })

  await expect.poll(() => reported.filter((e) => e.type === 'ERROR').map((e) => e.label))
    .toContain('PUT /guests/{id} 500')
  expect(JSON.stringify(reported)).not.toContain('edea947b')
})
