import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/**
 * A question written in the admin's FAQ appears on the public FAQ page
 * (QA 19.12.2026). Before, the admin list was saved and the public page read
 * only its built-in translations, so nothing the admin wrote was ever seen.
 */

const ADMIN = '11111111-1111-1111-1111-111111111111'
const json = (route, body, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('cookie_consent', 'declined')
    localStorage.setItem('cookie_consent_version', '2')
  })
})

test('the public page adds the admin questions for its language, in the chosen section', async ({ page }) => {
  const asked = []
  await page.route('**/public/faq**', (route) => {
    const lang = new URL(route.request().url()).searchParams.get('lang')
    asked.push(lang)
    const items = {
      mk: [
        { id: 'a1', question: 'Може ли да платам на рати?', answer: 'Не, плаќањето е еднократно.', groupKey: 'pricing' },
        { id: 'a2', question: 'Дали работите викенд?', answer: 'Да, поддршката одговара и викенд.', groupKey: 'other' },
      ],
      en: [{ id: 'a3', question: 'Do you work weekends?', answer: 'Yes.', groupKey: 'other' }],
    }
    return json(route, items[lang] || [])
  })

  await page.goto('/mk/faq')
  await expect.poll(() => asked).toContain('mk')

  const pricing = page.locator('section', { has: page.getByRole('heading', { name: 'Пакети и плаќање' }) })
  await expect(pricing.getByText('Може ли да платам на рати?')).toBeVisible()
  const other = page.locator('section', { has: page.getByRole('heading', { name: 'Друго' }) })
  await expect(other.getByText('Дали работите викенд?')).toBeVisible()
  await expect(page.getByText('Do you work weekends?')).toHaveCount(0)
})

test('when the FAQ service fails, the built-in questions still show', async ({ page }) => {
  await page.route('**/public/faq**', (route) => json(route, { message: 'down' }, 500))
  await page.goto('/mk/faq')
  await expect(page.locator('.faq-item').first()).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Друго' })).toHaveCount(0)
})

test('a copied link opens the exact question, clear of the sticky header', async ({ page }) => {
  await page.route('**/public/faq**', (route) => json(route, []))
  await page.route('**/public/packages/category/**', (route) => {
    const birthday = route.request().url().endsWith('BIRTHDAY')
    return json(route, [
      { packageType: 'INV_BASIC', price: birthday ? 990 : 2999, currentPrice: birthday ? 990 : 2999 },
      { packageType: 'GALLERY_BASIC', price: 500, currentPrice: 500 },
    ])
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/mk/faq#edit-after-sending')

  const item = page.locator('#edit-after-sending')
  await expect(item.locator('.faq-question')).toHaveAttribute('aria-expanded', 'true')
  await expect(page.locator('#payment .faq-question')).toHaveAttribute('aria-expanded', 'false')
  await expect.poll(async () => Math.round((await item.boundingBox()).y)).toBeLessThan(140)
  const header = await page.locator('header').first().boundingBox()
  expect((await item.boundingBox()).y).toBeGreaterThanOrEqual(Math.max(0, header.y + header.height) - 1)

  await page.locator('#payment .faq-question').click()
  const birthday = page.getByTestId('faq-prices').first().getByRole('link', { name: /Родендени/ })
  await expect(birthday).toContainText('од 990 ден.')
  await expect(birthday).toHaveAttribute('href', '/mk/packages?category=birthday')
})

test('the admin form sends the language and section', async ({ page }) => {
  const sent = []
  await page.route('**/v1/api/**', (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace('/v1/api', '')
    if (path === '/faq' && request.method() === 'POST') {
      sent.push(request.postDataJSON())
      return json(route, { id: 'n1', ...request.postDataJSON() })
    }
    if (path === '/faq') return json(route, [])
    if (path === '/me/privileges') return json(route, [])
    return json(route, null)
  })
  await signIn(page, { userId: ADMIN, eventId: 'none', lang: 'mk', roles: ['ADMIN', 'USER'] })
  await page.goto('/mk/admin/faq')

  await page.getByTestId('create').click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('input.form-input').first().fill('Дали работите викенд?')
  await dialog.locator('textarea').fill('Да.')
  await dialog.locator('#faq-lang').selectOption('mk')
  await dialog.locator('#faq-group').selectOption('pricing')
  await dialog.getByRole('button', { name: /Зачувај|Креирај|Додади/ }).click()

  await expect.poll(() => sent[0]).toMatchObject({ question: 'Дали работите викенд?', lang: 'mk', groupKey: 'pricing' })
})
