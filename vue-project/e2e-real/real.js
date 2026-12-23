// Helpers for the real-stack run. See playwright.real.config.js.
import { expect } from '@playwright/test'

export const FE = process.env.REAL_BASE_URL || 'http://localhost:5173'
export const API = process.env.REAL_API_URL || 'http://localhost:8081/v1/api'
export const IAM = process.env.REAL_IAM_URL || 'http://localhost:8282'
export const MAIL = process.env.REAL_MAIL_URL || 'http://localhost:8099'
// Seeded by the BE demo data (ivy-events-be/TEST-USERS.md); local only.
export const ADMIN = { email: process.env.REAL_ADMIN_EMAIL || 'admin@ivy.test', password: process.env.REAL_ADMIN_PASSWORD || 'Test123!' }
export const PASSWORD = 'E2e-Lozinka1!'

export function uniqueEmail(tag) {
  return `e2e-${tag}-${Date.now()}-${Math.floor(Math.random() * 1e4)}@ivy.test`.toLowerCase()
}

/** Waits for a mail to this address (newer than `since`) and returns it. */
export async function mailTo(request, email, { since = 0, subject } = {}) {
  let found
  await expect.poll(async () => {
    const res = await request.get(`${MAIL}/messages?to=${encodeURIComponent(email)}`)
    const list = (await res.json()).filter((m) => m.at >= since && (!subject || subject.test(m.subject)))
    found = list[list.length - 1]
    return !!found
  }, { timeout: 60_000, message: `no mail reached ${email}` }).toBe(true)
  return found
}

export async function codeFor(request, email, opts) {
  const mail = await mailTo(request, email, opts)
  const code = mail.html.replace(/<[^>]+>/g, ' ').match(/\b(\d{6})\b/)
  expect(code, `no 6-digit code in "${mail.subject}"`).toBeTruthy()
  return { code: code[1], mail }
}

/** Fills the signup form by field type, so it works in every language. */
export async function fillPersonal(page, { first, last, email }) {
  const form = page.locator('form').filter({ has: page.locator('input[type="email"]') })
  const texts = form.locator('input[type="text"], input:not([type])')
  await texts.nth(0).fill(first)
  await texts.nth(1).fill(last)
  await form.locator('input[type="email"]').fill(email)
  await form.locator('input[type="password"]').nth(0).fill(PASSWORD)
  await form.locator('input[type="password"]').nth(1).fill(PASSWORD)
  await form.locator('input[type="checkbox"]').last().check()
}

export async function submitAndVerify(page, request, lang, email, since) {
  await page.locator('form button[type="submit"]').click()
  await expect(page).toHaveURL(new RegExp(`/${lang}/auth/verify-email`))
  const { code, mail } = await codeFor(request, email, { since })
  await page.locator('input').first().fill(code)
  await page.locator('form').first().evaluate((form) => form.requestSubmit())
  return mail
}

export async function apiLogin(request, email, password) {
  const res = await request.post(`${IAM}/public/users/login`, {
    headers: { Origin: FE }, data: { username: email, password },
  })
  expect(res.ok(), `login ${email}: ${res.status()}`).toBeTruthy()
  const body = await res.json()
  return body.accessToken || body.access_token
}

export function bearer(token) {
  return { Authorization: `Bearer ${token}` }
}

export async function pageToken(page) {
  return page.evaluate(() => localStorage.getItem('access_token'))
}
