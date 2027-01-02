/* global process */
import { test, expect } from '@playwright/test'
import { fakeToken } from './support/session.js'

/** Each sign-up form says what is wrong under the field, goes to the first, and keeps what was typed (UI-07). */
const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
const PASSWORD = 'Lozinka1!'

async function stub(page) {
  const state = { asked: 0, answer: (route) => json(route, { username: 'ana' }) }
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route('**/v1/api/**', (route) => json(route, { success: true, data: [] }))
  await page.route('**/public/vendor-types**', (route) => json(route, { success: true, data: [{ code: 'PHOTOGRAPHY', capabilities: [] }] }))
  await page.route('**/public/users/register', async (route) => {
    state.asked++
    await new Promise((done) => setTimeout(done, 400))
    return state.answer(route)
  })
  const token = fakeToken({ sub: '33333333-3333-3333-3333-333333333333', roles: ['USER'] })
  await page.route('**/public/users/login', (route) => json(route, { access_token: token, refresh_token: 'r', id_token: token, expires_in: 300 }))
  return state
}
const input = (page, name) => page.locator(`input[autocomplete="${name}"]`)
/** Invalid, tied to a text that is on the page, and with the keyboard on it. */
async function says(page, field, { focused = false } = {}) {
  await expect(field).toHaveAttribute('aria-invalid', 'true')
  await expect(page.locator(`#${await field.getAttribute('aria-describedby')}`)).toBeVisible()
  if (focused) { await expect(field).toBeFocused(); await expect(field).toBeInViewport() }
}
async function contact(page, { email = 'ana@example.com' } = {}) {
  await input(page, 'given-name').fill('Ана')
  await input(page, 'family-name').fill('Ристеска')
  await input(page, 'email').fill(email)
  await input(page, 'new-password').nth(0).fill(PASSWORD)
  await input(page, 'new-password').nth(1).fill(PASSWORD)
}

const FORMS = {
  user: { address: '/mk/auth/signup' },
  agency: { address: '/mk/auth/signup?type=agency', first: 'organization', fill: async (page) => { await input(page, 'organization').fill('Ивена'); await input(page, 'address-level2').fill('Скопје'); await input(page, 'tel').fill('070123456') } },
  vendor: { address: '/mk/auth/signup?type=vendor', first: 'organization', fill: async (page) => { await input(page, 'organization').fill('Светлина'); await page.getByTestId('vendor-type').selectOption({ index: 1 }); await input(page, 'address-level2').fill('Битола'); await input(page, 'tel').fill('070123456') } },
}

for (const [name, form] of Object.entries(FORMS)) {
  test(`${name}: an empty form, a wrong contact, back, and a service that is down`, async ({ page }) => {
    // A phone with its keyboard open.
    await page.setViewportSize({ width: 360, height: 420 })
    const state = await stub(page)
    await page.goto(form.address)
    const submit = page.locator('form button[type="submit"]')
    if (form.fill) {
      const next = page.getByTestId('signup-next')
      await next.click()
      await says(page, input(page, form.first), { focused: true })
      for (const each of ['address-level2', 'tel']) await says(page, input(page, each))
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/signup-${name}.png` })
      await form.fill(page)
      await expect(page.locator('[data-testid="signup-part-business"] [aria-invalid="true"]')).toHaveCount(0)
      await input(page, 'tel').fill('12')
      await next.click()
      await says(page, input(page, 'tel'), { focused: true })
      await input(page, 'tel').fill('070123456')
      await next.click()
    }
    await submit.click()
    await says(page, input(page, 'given-name'), { focused: true })
    if (process.env.SHOTS && !form.fill) await page.screenshot({ path: `${process.env.SHOTS}/signup-${name}.png` })
    for (const each of ['family-name', 'email']) await says(page, input(page, each))
    await contact(page, { email: 'ana@' })
    await submit.click()
    await says(page, input(page, 'email'), { focused: true })
    if (form.fill) {
      await page.getByTestId('signup-back').click()
      await expect(input(page, 'tel')).toHaveValue('070123456')
      await page.getByTestId('signup-next').click()
    }
    await expect(input(page, 'given-name')).toHaveValue('Ана')
    await input(page, 'email').fill('ana@example.com')
    await submit.click()
    await says(page, page.locator('form input[type="checkbox"]').last(), { focused: true })
    expect(state.asked).toBe(0)
    await page.locator('form input[type="checkbox"]').last().check()

    state.answer = (route) => json(route, { success: false, status: 503 }, 503)
    await submit.dblclick()
    await expect(page.locator('form .error')).toBeVisible()
    expect(state.asked).toBe(1)
    await expect(input(page, 'email')).toHaveValue('ana@example.com')
    await expect(input(page, 'family-name')).toHaveValue('Ристеска')
    expect(await page.evaluate((secret) => JSON.stringify({ ...localStorage, ...sessionStorage }).includes(secret), PASSWORD)).toBe(false)

    state.answer = (route) => json(route, { username: 'ana' })
    await submit.dblclick()
    await expect(page).not.toHaveURL(/auth\/signup/)
    expect(state.asked).toBe(2)
    expect(await page.evaluate((secret) => JSON.stringify({ ...localStorage, ...sessionStorage }).includes(secret), PASSWORD)).toBe(false)
  })
}

test('an address that already has an account is said under it', async ({ page }) => {
  const state = await stub(page)
  await page.goto('/mk/auth/signup')
  await contact(page)
  await page.locator('form input[type="checkbox"]').last().check()
  state.answer = (route) => json(route, { success: false, status: 409, errorCode: 'CONFLICT' }, 409)
  await page.locator('form button[type="submit"]').click()
  await says(page, input(page, 'email'), { focused: true })
  await input(page, 'email').fill('druga@example.com')
  await expect(input(page, 'email')).not.toHaveAttribute('aria-invalid', 'true')
})
