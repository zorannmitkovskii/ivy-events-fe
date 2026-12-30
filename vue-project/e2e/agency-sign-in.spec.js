import { test, expect } from '@playwright/test'
import { fakeToken, signIn } from './support/session.js'

/**
 * AG-38 — signing in to the agency workspace in a browser that holds a guest's
 * invitation and an old choice of package. The sign-in is the agency's, ends
 * on the page asked for, and saves nothing; "Import draft" does, once.
 */

const OWNER = '11111111-1111-1111-1111-111111111111'
const CREATED = '77777777-7777-7777-7777-777777777777'
const HOME = {
  viewer: 'OWNER', today: '2026-12-30', rangeDays: 7, riskWindowDays: 30,
  kpis: { activeEvents: 0, activeEventsSoon: 0, overdueTasks: 0, awaitingRsvp: 0, vendorsAwaiting: 0, vendorsAwaitingEvents: 0, overBudgetEvents: 0 },
  attention: [], deadlines: [], events: [], vendorDecisions: [], team: { members: [], unassignedOverdue: 0 }, budget: null,
}

const wrapped = (route, data, status = 200) => route.fulfill({
  status, contentType: 'application/json', body: JSON.stringify({ success: status < 400, message: null, data }),
})

/** Every write is remembered: signing in must not make one about an event. */
async function stub(page, roles) {
  const writes = []
  await page.route('**/v1/api/**', (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace(/^.*\/v1\/api/, '')
    if (path === '/public/users/login') return wrapped(route, null).catch(() => {})
    if (request.method() !== 'GET') writes.push({ path, body: request.postDataBuffer()?.toString('utf8') || '' })
    if (path === '/events/full') return wrapped(route, { event: { id: CREATED }, eventDetails: [], agendas: [], ourStories: [] })
    if (/agency.*home/.test(path)) return wrapped(route, HOME)
    return wrapped(route, null)
  })
  await page.route('**/public/users/login', (route) => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ access_token: fakeToken({ sub: OWNER, roles }), refresh_token: 'r' }),
  }))
  return { events: () => writes.filter((w) => w.path.startsWith('/events')) }
}

async function leftovers(page) {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('__seeded')) return
    sessionStorage.setItem('__seeded', '1')
    localStorage.setItem('cookie_consent', 'rejected')
    localStorage.setItem('lang', 'en')
    const onboarding = JSON.parse(localStorage.getItem('onboarding_state_v1') || '{}')
    localStorage.setItem('onboarding_state_v1', JSON.stringify({
      ...onboarding, selectedCategory: 'WEDDING', eventDetails: {}, invitationName: 'coastal-breeze',
      selectedPackageType: 'GALLERY_5GB', selectedPackageCategory: 'GALLERY', packagePickedLast: true,
    }))
    localStorage.setItem('invitation_draft_v1', JSON.stringify({
      eventDetails: [], agenda: [], ourStory: [], theme: null, sectionState: null,
      fullPayload: { name: 'Ана & Марко', categoryType: 'WEDDING', invitationName: 'coastal-breeze', clientRequestId: 'key-1' },
      clientRequestId: 'key-1', updatedAt: new Date().toISOString(),
    }))
  })
}

async function logIn(page) {
  await page.locator('input[type="email"]').fill('agency@example.com')
  await page.locator('input[type="password"]').fill('a-test-password')
  await page.locator('form.auth-form button[type="submit"]').click()
}

test('the agency sign-in shows no invitation or price, opens the page asked for and saves nothing', async ({ page }) => {
  const api = await stub(page, ['AGENCY', 'USER'])
  await leftovers(page)
  await page.goto('/en/agency/tasks')

  await expect(page.getByRole('heading', { name: 'Sign in to the agency workspace' })).toBeVisible()
  await expect(page.getByTestId('chosen-plan')).toHaveCount(0)
  await expect(page.getByTestId('draft-auth-notice')).toHaveCount(0)
  await expect(page.locator('main, body').first()).not.toContainText('Coastal Breeze')

  await logIn(page)
  await expect(page).toHaveURL(/\/en\/agency\/tasks$/)
  await page.reload()
  await expect(page).toHaveURL(/\/en\/agency\/tasks$/)
  expect(api.events()).toHaveLength(0)
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('invitation_draft_v1')).fullPayload.name)).toBe('Ана & Марко')
})

test('the draft is imported once, to the owner chosen', async ({ page }) => {
  const api = await stub(page, ['AGENCY', 'USER'])
  await leftovers(page)
  await page.goto('/en/agency/dashboard')
  await logIn(page)

  const card = page.getByTestId('draft-import')
  await expect(card).toContainText('Ана & Марко')
  await page.getByTestId('draft-import-open').click()
  await expect(page.getByTestId('draft-import-confirm')).toBeDisabled()
  await page.getByRole('radio', { name: /My own event/ }).check()
  await page.getByTestId('draft-import-confirm').click()

  await expect(page).toHaveURL(new RegExp(`eventId=${CREATED}`))
  const sent = api.events().filter((w) => w.path === '/events/full')
  expect(sent).toHaveLength(1)
  expect(sent[0].body).toContain('"personal":true')
  expect(sent[0].body).toContain('"clientRequestId":"key-1"')

  await page.goto('/en/agency/dashboard')
  await expect(page.getByRole('heading', { name: 'Agency dashboard' })).toBeVisible()
  await expect(page.getByTestId('draft-import')).toHaveCount(0)
})

test('an account without an agency is told so, and nothing is saved', async ({ page }) => {
  const api = await stub(page, ['USER'])
  await leftovers(page)
  await page.goto('/en/agency/dashboard')
  await logIn(page)

  await expect(page).toHaveURL(/\/en\/agency-access$/)
  await expect(page.getByRole('heading', { name: 'This page is for agencies' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Continue with the invitation' })).toBeVisible()
  expect(api.events()).toHaveLength(0)
})

test('Google gives the page asked for back', async ({ page }) => {
  const api = await stub(page, ['AGENCY', 'USER'])
  await leftovers(page)
  await page.route('**/protocol/openid-connect/auth**', (route) => {
    const back = new URL(route.request().url()).searchParams.get('redirect_uri')
    return route.fulfill({ status: 302, headers: { location: `${back}?code=abc` } })
  })
  await page.route('**/protocol/openid-connect/token**', (route) => route.fulfill({
    status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
    body: JSON.stringify({ access_token: fakeToken({ sub: OWNER, roles: ['AGENCY', 'USER'] }), refresh_token: 'r' }),
  }))
  await page.goto('/en/agency/calendar')
  await page.getByRole('button', { name: /google/i }).click()

  await expect(page).toHaveURL(/\/en\/agency\/calendar$/)
  expect(api.events()).toHaveLength(0)
})

test('a phone keeps the import card inside the screen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 })
  await stub(page, ['AGENCY', 'USER'])
  await signIn(page, { userId: OWNER, eventId: '', lang: 'en', roles: ['AGENCY', 'USER'] })
  await leftovers(page)
  await page.goto('/en/agency/dashboard')
  await expect(page.getByTestId('draft-import')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})
