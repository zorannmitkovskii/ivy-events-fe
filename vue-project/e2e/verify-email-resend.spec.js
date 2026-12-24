import { test, expect } from '@playwright/test'

/**
 * "Испрати код повторно" on the verify page. It was an empty function and IAM
 * had no endpoint: a signup whose code expired was stuck. Now it asks IAM for a
 * new code, says so, and waits 30 s before it can be pressed again.
 */
const json = (route, body, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

async function onVerifyPage(page) {
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route('**/v1/api/**', (route) => json(route, null))
  await page.route('**/public/users/register', (route) => json(route, { username: 'nova' }))
  await page.goto('/mk/auth/signup')
  await page.getByLabel('Име', { exact: true }).fill('Нова')
  await page.getByLabel('Презиме').fill('Новаковска')
  await page.getByLabel('Е-пошта').fill('nova@example.com')
  await page.getByLabel('Лозинка', { exact: true }).fill('Lozinka1!')
  await page.getByLabel('Потврди Лозинка').fill('Lozinka1!')
  await page.locator('input[type="checkbox"]').first().check()
  await page.locator('form button[type="submit"]').click()
  await expect(page).toHaveURL(/\/mk\/auth\/verify-email/)
}

test('sends a new code and waits before the next one', async ({ page }) => {
  let sent = null
  await page.route('**/public/auth/verify-email/resend', (route) => {
    sent = route.request().postDataJSON()
    return json(route, { success: true, data: null })
  })
  await onVerifyPage(page)

  const button = page.getByTestId('verify-resend')
  await button.click()

  await expect(page.getByTestId('verify-resend-info')).toContainText('Испративме нов код на nova@example.com')
  expect(sent).toEqual({ email: 'nova@example.com', lang: 'mk' })
  await expect(button).toBeDisabled()
  await expect(button).toHaveText(/Испрати повторно за \d+ с/)
})

test('tells somebody who already had an account where to go', async ({ page }) => {
  await onVerifyPage(page)

  await expect(page.getByTestId('verify-have-account')).toContainText('Веќе имате сметка со оваа адреса?')
  await page.getByTestId('verify-sign-in').click()
  await expect(page).toHaveURL(/\/mk\/auth\/login/)
})

test('says so when the server refuses too many requests', async ({ page }) => {
  await page.route('**/public/auth/verify-email/resend', (route) => json(route, { success: false }, 429))
  await onVerifyPage(page)

  await page.getByTestId('verify-resend').click()
  await expect(page.getByText('Премногу барања')).toBeVisible()
})
