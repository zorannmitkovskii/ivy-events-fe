import { test, expect } from '@playwright/test'
import { fakeToken } from './support/session.js'

/**
 * Signing up as an agency, end to end in the browser.
 *
 * <p>An agency starts as an ordinary account plus an application; the
 * administrator's approval is what gives it the agency role. So: what the form
 * sends, what the person sees while they wait, and that the approval opens the
 * agency's workspace. IAM, Keycloak and the API are stubbed.
 */

const OWNER = '33333333-3333-3333-3333-333333333333'

const json = (route, body, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
const tokensFor = (roles) => {
  const token = fakeToken({ sub: OWNER, roles })
  return { access_token: token, refresh_token: 'r', id_token: token, expires_in: 300 }
}

/** `state.approved` is the administrator's decision; the next token carries the role. */
async function stub(page) {
  const state = { registered: null, applications: [], approved: false, applyFails: false }
  const tokens = () => tokensFor(state.approved ? ['AGENCY', 'USER'] : ['USER'])
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route('**/v1/api/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace('/v1/api', '')
    if (path === '/public/agency-applications') {
      if (state.applyFails) return json(route, { success: false }, 503)
      state.applications.push(route.request().postDataJSON())
      return json(route, { success: true, data: { id: 'a-1', status: 'PENDING' } })
    }
    if (path === '/agency-applications/mine') {
      const sent = state.applications.at(-1)
      return json(route, { success: true, data: sent ? { id: 'a-1', name: sent.name, status: state.approved ? 'ACTIVE' : 'PENDING' } : null })
    }
    return json(route, null)
  })
  await page.route('**/public/users/register', (route) => {
    state.registered = route.request().postDataJSON()
    return json(route, { username: 'ana' })
  })
  await page.route('**/public/auth/verify-email', (route) => json(route, { status: 'verified' }))
  await page.route('**/public/users/login', (route) => json(route, tokens()))
  await page.route('**/assign-role**', (route) => json(route, {}))
  await page.route('**/protocol/openid-connect/token', (route) => json(route, tokens()))
  return state
}

async function signUp(page) {
  await page.goto('/mk/auth/signup')
  await page.getByText('Агенција', { exact: true }).click()
  await page.getByLabel('Име на агенцијата').fill('Ивена Агенција')
  await page.getByLabel('Град').fill('Скопје')
  await page.getByLabel(/^Телефон/).fill('070123456')
  await page.getByLabel('Име', { exact: true }).fill('Ана')
  await page.getByLabel('Презиме').fill('Ивановска')
  await page.getByLabel('Е-пошта').fill('ana@ivena.mk')
  await page.getByLabel('Лозинка', { exact: true }).fill('Lozinka1!')
  await page.getByLabel('Потврди Лозинка').fill('Lozinka1!')
  await page.locator('input[type="checkbox"]').first().check()
  await page.locator('form button[type="submit"]').click()
  // Signed in straight away with the password just chosen: the code is asked
  // for only before publishing and paying, not here (AuthSignupPage,
  // signInAfterSignup). The code page is the fallback for a refused sign-in.
  await expect(page).not.toHaveURL(/\/auth\/(signup|verify-email)/)
}

test('an agency applies, waits with a personal account, and gets its workspace on approval', async ({ page }) => {
  const state = await stub(page)
  await signUp(page)

  // While it waits: an ordinary account, told where the application stands.
  const banner = page.getByTestId('agency-application-banner')
  await expect(banner).toContainText('Ивена Агенција')
  await expect(banner.getByRole('button')).toHaveCount(0)
  await expect(page).not.toHaveURL(/\/agency\//)
  expect(state.registered).toMatchObject({ accountType: 'PERSONAL', email: 'ana@ivena.mk' })
  expect(state.applications).toHaveLength(1)
  expect(state.applications[0]).toMatchObject({ name: 'Ивена Агенција', city: 'Скопје', country: 'MK', phone: '070123456', ownerEmail: 'ana@ivena.mk' })

  state.approved = true
  await page.reload()
  await banner.getByRole('button').click()
  await expect(page).toHaveURL(/\/mk\/agency\/dashboard/)
})

test('an application that could not be sent at signup is sent after signing in', async ({ page }) => {
  const state = await stub(page)
  state.applyFails = true
  await signUp(page)
  await expect(page).toHaveURL(/\/mk\/event-/)
  expect(state.applications).toHaveLength(0)

  state.applyFails = false
  await page.reload()
  await expect(page.getByTestId('agency-application-banner')).toContainText('Ивена Агенција')
  expect(state.applications).toHaveLength(1)
})
