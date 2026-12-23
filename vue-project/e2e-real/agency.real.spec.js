// An agency, end to end on the real stack: signup → code → pending application
// → the administrator approves → the owner gets the agency workspace.
import { test, expect } from '@playwright/test'
import { API, ADMIN, uniqueEmail, submitAndVerify, apiLogin, bearer, PASSWORD } from './real.js'

test('an agency signs up, is approved by the administrator and opens its workspace', async ({ page, request }) => {
  const email = uniqueEmail('agency')
  const name = `E2E Агенција ${Date.now()}`
  const since = Date.now()

  await page.goto('/mk/auth/signup')
  await page.getByText('Агенција', { exact: true }).click()
  await page.getByLabel('Име на агенцијата').fill(name)
  await page.getByLabel('Град').fill('Скопје')
  await page.getByLabel(/^Телефон/).fill('070123456')
  await page.getByLabel('Име', { exact: true }).fill('Ана')
  await page.getByLabel('Презиме').fill('Тестовска')
  await page.getByLabel('Е-пошта').fill(email)
  await page.getByLabel('Лозинка', { exact: true }).fill(PASSWORD)
  await page.getByLabel(/Потврди Лозинка/i).fill(PASSWORD)
  await page.locator('input[type="checkbox"]').first().check()
  await submitAndVerify(page, request, 'mk', email, since)

  const banner = page.getByTestId('agency-application-banner')
  await expect(banner).toContainText(name)
  await expect(page).not.toHaveURL(/\/agency\//)

  // The administrator approves over the real API.
  const admin = await apiLogin(request, ADMIN.email, ADMIN.password)
  const list = await (await request.get(`${API}/admin/agencies/registry`, { headers: bearer(admin) })).json()
  const agency = list.data.items.find((a) => a.name === name)
  expect(agency, 'the application reached the admin registry').toBeTruthy()
  const approved = await request.post(`${API}/admin/agencies/${agency.id}/approve`, { headers: bearer(admin) })
  expect(approved.ok(), `approve: ${approved.status()}`).toBeTruthy()

  // The owner gets the role through IAM/Keycloak and opens the workspace.
  await page.reload()
  await banner.getByRole('button').click()
  await expect(page).toHaveURL(/\/mk\/agency\/dashboard/)
})
