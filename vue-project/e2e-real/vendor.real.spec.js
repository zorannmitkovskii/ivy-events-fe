// A vendor, end to end on the real stack (FD-05): signup → code → portal draft
// → profile + 3 photos → submit → the administrator approves → no banner.
import { test, expect } from '@playwright/test'
import { API, ADMIN, uniqueEmail, submitAndVerifyOnCodePage, apiLogin, bearer, pageToken, mailTo, PASSWORD } from './real.js'

const FILLER = { TEXT: 'Тест', LONG_TEXT: 'Опис за тест на целиот тек.', NUMBER: '5', MONEY: '500', URL: 'https://example.com', TAGS: 'класичен' }

test('a vendor signs up, completes the profile, is approved and goes live', async ({ page, request }) => {
  const email = uniqueEmail('vendor')
  const name = `E2E Фото ${Date.now()}`
  const since = Date.now()

  await page.goto('/mk/become-vendor')
  await expect(page).toHaveURL(/\/mk\/auth\/signup\?type=vendor/)
  await page.getByLabel('Име на бизнисот').fill(name)
  await page.getByTestId('vendor-type').selectOption('PHOTOGRAPHY')
  await page.getByLabel('Град').fill('Скопје')
  await page.getByLabel(/^Телефон/).fill('070123456')
  await page.getByLabel('Име', { exact: true }).fill('Ана')
  await page.getByLabel('Презиме').fill('Тестовска')
  await page.getByLabel('Е-пошта').fill(email)
  await page.getByLabel('Лозинка', { exact: true }).fill(PASSWORD)
  await page.getByLabel(/Потврди Лозинка/i).fill(PASSWORD)
  await page.locator('input[type="checkbox"]').first().check()
  await submitAndVerifyOnCodePage(page, request, 'mk', email, since)

  await expect(page).toHaveURL(/\/mk\/vendor\/home/)
  const banner = page.getByTestId('vendor-status')
  await expect(banner).toBeVisible()
  await expect(banner.getByRole('button', { name: 'Поднеси за одобрување' })).toBeDisabled()

  // The token the portal holds already carries the vendor role from IAM.
  const token = await pageToken(page)
  const headers = bearer(token)

  // Profile fields the schema asks for, then 3 real images.
  const schema = (await (await request.get(`${API}/vendor-portal/application/schema?type=PHOTOGRAPHY`, { headers })).json()).data
  const fields = { description: FILLER.LONG_TEXT }
  for (const f of schema.fields) if (f.required && !['name', 'city', 'type'].includes(f.key)) fields[f.key] = fields[f.key] || FILLER[f.kind] || 'Тест'
  const saved = await request.put(`${API}/vendor-portal/application/fields`, { headers, data: fields })
  expect(saved.ok(), `fields: ${saved.status()} ${await saved.text()}`).toBeTruthy()

  const image = await page.screenshot()
  for (let i = 1; i <= 3; i++) {
    const up = await request.post(`${API}/vendor-portal/media`, {
      headers, multipart: { file: { name: `photo-${i}.png`, mimeType: 'image/png', buffer: image }, title: `Фото ${i}` },
    })
    expect(up.ok(), `photo ${i}: ${up.status()}`).toBeTruthy()
  }

  await page.reload()
  const submit = banner.getByRole('button', { name: 'Поднеси за одобрување' })
  await expect(submit).toBeEnabled()
  await submit.click()

  // The administrator approves; the vendor is told by e-mail.
  const admin = await apiLogin(request, ADMIN.email, ADMIN.password)
  const queue = (await (await request.get(`${API}/vendor-portal/application/queue`, { headers: bearer(admin) })).json()).data
  const item = queue.find((v) => v.name === name)
  expect(item, 'the application reached the moderation queue').toBeTruthy()
  const decidedAt = Date.now()
  const decided = await request.post(`${API}/vendor-portal/application/${item.id ?? item.vendorId}/decision`, {
    headers: bearer(admin), data: { decision: 'APPROVED' },
  })
  expect(decided.ok(), `decision: ${decided.status()} ${await decided.text()}`).toBeTruthy()
  await mailTo(request, email, { since: decidedAt })

  await page.reload()
  await expect(page.locator('.kpis')).toBeVisible()
  await expect(page.getByTestId('vendor-status')).toHaveCount(0)
})
