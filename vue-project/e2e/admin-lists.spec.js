import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** AD-16, AD-19: the contacts by keyboard, and what a failed or empty list looks like. The API is stubbed. */

const ROWS = [
  { id: 'c-1', name: 'Ана Пример', email: 'ana@test.mk', subject: 'Прашање', message: 'Здраво', status: 'IN_REVIEW', createdAt: '2026-12-30T10:00:00Z' },
  { id: 'c-2', name: 'Марко Тест', email: 'marko@test.mk', subject: 'Соработка', message: 'Здраво', status: 'RESOLVED', createdAt: '2026-12-29T10:00:00Z' },
]

async function open(page, answer) {
  await signIn(page, { userId: '11111111-1111-1111-1111-111111111111', roles: ['ADMIN'] })
  await page.route('**/v1/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    if (path.includes('/contact-us')) return answer(route)
    return route.fulfill({ contentType: 'application/json', body: '[]' })
  })
  await page.goto('/mk/admin/contacts')
}

test('a contact is resolved with the keyboard, with a visible focus', async ({ page }) => {
  await open(page, (route) => route.fulfill({ json: route.request().method() === 'GET' ? ROWS : ROWS[0] }))
  const view = page.getByRole('button', { name: 'Прегледај ја пораката од Ана Пример' })
  await view.focus()
  await page.keyboard.press('Tab')
  const resolve = page.getByRole('button', { name: 'Означи како решена: Ана Пример' })
  await expect(resolve).toBeFocused()
  expect(await resolve.evaluate((button) => getComputedStyle(button).outlineStyle)).not.toBe('none')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Врати во преглед: Ана Пример' })).toBeVisible()
})

test('a change that fails is said, and the row stays as it was', async ({ page }) => {
  await open(page, (route) => (route.request().method() === 'GET' ? route.fulfill({ json: ROWS }) : route.fulfill({ status: 500, json: {} })))
  await page.getByRole('button', { name: 'Означи како решена: Ана Пример' }).click()
  await expect(page.getByText('Статусот на „Ана Пример“ не се смени.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Означи како решена: Ана Пример' })).toBeVisible()
})

test('a failed load offers another try; an empty list says there is nothing yet', async ({ page }) => {
  let down = true
  await open(page, (route) => (down ? route.fulfill({ status: 500, json: {} }) : route.fulfill({ json: [] })))
  await expect(page.getByTestId('list-failed')).toBeVisible()
  down = false
  await page.getByRole('button', { name: 'Обиди се повторно' }).click()
  await expect(page.getByTestId('list-empty')).toContainText('Сè уште нема контакт пораки')
})
