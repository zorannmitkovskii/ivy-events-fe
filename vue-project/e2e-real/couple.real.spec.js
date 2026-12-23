// A couple, end to end on the real stack: signup in mk/sq/en, the code from the
// real mail pipeline, first event + invitation, then forgot password and login.
import { test, expect } from '@playwright/test'
import {
  API, uniqueEmail, fillPersonal, submitAndVerify, submitSignup, confirmFromBanner, apiLogin, codeFor,
  bearer, pageToken, claimsOf, PASSWORD,
} from './real.js'

const subjects = {}

for (const lang of ['mk', 'sq', 'en']) {
  test(`couple signs up in ${lang} and is verified with the mailed code`, async ({ page, request }) => {
    const email = uniqueEmail(`couple-${lang}`)
    const since = Date.now()
    await page.goto(`/${lang}/auth/signup`)
    await fillPersonal(page, { first: 'Ана', last: 'Тестовска', email })
    const mail = await submitAndVerify(page, request, lang, email, since)
    subjects[lang] = mail.subject
    await expect(page).toHaveURL(new RegExp(`/${lang}/(event-|dashboard)`))
    // The account really exists in Keycloak and logs in through IAM.
    expect(await apiLogin(request, email, PASSWORD)).toBeTruthy()
  })
}

test('signed in before the code; paying waits for it, and works after it', async ({ page, request }) => {
  const email = uniqueEmail('couple-later')
  const since = Date.now()
  await page.goto('/en/auth/signup')
  await fillPersonal(page, { first: 'Ana', last: 'Later', email })
  await submitSignup(page)

  // In the app at once, with an unconfirmed address in the token.
  const before = await pageToken(page)
  expect(claimsOf(before).email_verified).toBe(false)
  const cpayInit = `${new URL(API).origin}/api/cpay/init`
  const refused = await request.post(cpayInit, { headers: bearer(before), data: { packageTypes: ['INV_BASIC'] } })
  expect(refused.status()).toBe(403)
  expect((await refused.json()).data.errorCode).toBe('EMAIL_NOT_VERIFIED')

  // The code from the real mail, through the banner's dialog.
  await confirmFromBanner(page, request, 'en', email, since)
  const after = await pageToken(page)
  expect(claimsOf(after).email_verified).toBe(true)
  const allowed = await request.post(cpayInit, { headers: bearer(after), data: { packageTypes: ['INV_BASIC'] } })
  // Past the e-mail check: whatever the payment rules answer next, it is not this.
  expect(allowed.status()).not.toBe(403)
})

test('the code e-mail is written in the signup language', () => {
  test.skip(Object.keys(subjects).length < 3, 'needs the three signups above')
  expect(new Set(Object.values(subjects)).size).toBe(3)
})

test('a new couple creates the first event and saves an invitation', async ({ page, request }) => {
  const email = uniqueEmail('couple-event')
  const since = Date.now()
  await page.goto('/en/auth/signup')
  await fillPersonal(page, { first: 'Ana', last: 'Testovska', email })
  await submitAndVerify(page, request, 'en', email, since)
  await expect(page).toHaveURL(/\/en\/(event-|dashboard)/)

  await page.goto('/en/event-basics')
  await page.getByLabel("Bride's Name").fill('Ана')
  await page.getByLabel("Groom's Name").fill('Марко')
  await page.getByLabel('Date', { exact: true }).fill('2099-06-12')
  await page.getByLabel('Start time').fill('17:30')
  await page.getByLabel('Venue', { exact: true }).fill('Охрид')
  await page.getByLabel('Venue', { exact: true }).press('Enter')
  await expect(page).toHaveURL(/\/en\/event-invitations/)

  await page.getByTestId('invitation-card-use').first().click()
  await expect(page).toHaveURL(/\/en\/invitations\/.+edit=true/)
  await expect(page.locator('.hero-names, .couple-names').first()).toContainText('Ана')
  await page.getByTestId('editor-save').first().click()
  await expect(page).toHaveURL(/\/en\/dashboard/)

  // TD-06 §6 / §11: "Edit invitation" leads into the editor of this event's
  // invitation; a deep link opens the programme, a new item is saved without
  // any "Save" and is still there after a reload.
  await page.goto('/en/dashboard/events/overview')
  const top = page.getByTestId('top-edit-invitation')
  await expect(top).toHaveAttribute('href', /\/en\/invitations\/[^?]+\?edit=true&eventId=[0-9a-f-]{36}$/)
  const editorHref = await top.getAttribute('href')
  await page.goto(`${editorHref}&section=agendaList`)
  const sidebar = page.locator('aside.edit-sidebar')
  const panel = sidebar.locator('[data-open-section="agendaList"]')
  await expect(panel).toBeVisible()
  await expect(page).not.toHaveURL(/section=/)

  const created = page.waitForResponse((r) => r.request().method() === 'POST' && /\/agendas$/.test(new URL(r.url()).pathname))
  await panel.getByRole('button', { name: /Add the first programme item|Add Item/ }).first().click()
  expect((await created).ok()).toBeTruthy()
  const updated = page.waitForResponse((r) => ['PUT', 'PATCH'].includes(r.request().method()) && /\/agendas\/[^/]+$/.test(new URL(r.url()).pathname))
  await panel.getByRole('combobox', { name: 'Hours' }).first().selectOption('19')
  expect((await updated).ok()).toBeTruthy()
  await expect(page.getByTestId('save-status').first()).not.toHaveAttribute('data-status', 'saving')

  await page.reload()
  await sidebar.locator('[data-section-trigger="agendaList"]').click()
  await expect(panel).toContainText('19:00')
  await expect(page.locator('[data-edit-section="agendaList"]')).toContainText('19:00')
})

test('forgot password: the mailed code sets a new password that logs in', async ({ page, request }) => {
  const email = uniqueEmail('couple-reset')
  let since = Date.now()
  await page.goto('/mk/auth/signup')
  await fillPersonal(page, { first: 'Ана', last: 'Тестовска', email })
  await submitAndVerify(page, request, 'mk', email, since)
  await expect(page).toHaveURL(/\/mk\/(event-|dashboard)/)
  await page.evaluate(() => localStorage.clear())

  since = Date.now()
  await page.goto('/mk/auth/forgot-password')
  await page.locator('input[type="email"]').fill(email)
  await page.locator('form button[type="submit"]').first().click()
  const { code } = await codeFor(request, email, { since })
  await page.locator('input[type="text"]').first().fill(code)
  const newPassword = 'E2e-Nova-Lozinka2!'
  await page.locator('input[type="password"]').nth(0).fill(newPassword)
  await page.locator('input[type="password"]').nth(1).fill(newPassword)
  await page.locator('form button[type="submit"]').last().click()

  await expect.poll(async () => {
    try { return !!(await apiLogin(request, email, newPassword)) } catch { return false }
  }, { timeout: 30_000 }).toBe(true)
})
