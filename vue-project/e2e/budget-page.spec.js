import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/**
 * The budget page (QA 19.12.2026).
 *
 * <p>On production the subtitle named "October 2023", categories were English
 * words, "view all" did nothing, and an expense entered wrong could not be
 * removed.
 */

const USER_ID = '11111111-1111-1111-1111-111111111111'
const EVENT_ID = '8924484d-ff82-43f2-b8e2-405813312db9'
const EXPENSE_ID = '5b0b6a1e-0000-4000-8000-000000000001'

const SUMMARY = {
  id: 'b1', amount: 600000, remainAmount: 480000, currency: 'MKD',
  expensesByCategory: [{
    category: 'VENUE', totalAmount: 120000,
    expenses: [{ id: EXPENSE_ID, category: 'VENUE', name: 'Сала Александрија', amount: 120000, dueDate: '2027-06-01T00:00:00' }],
  }],
}

test('the budget is named in Macedonian and an expense can be removed after asking', async ({ page }) => {
  let deleted = false
  await page.route('**/v1/api/**', (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (request.method() === 'DELETE' && path.endsWith(`/expenses/${EXPENSE_ID}`)) {
      deleted = true
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{"success":true,"data":null}' })
    }
    if (path.includes('/budgets')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(SUMMARY) })
    }
    if (path.endsWith('/events/workspace')) return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{"success":true,"data":null}' })
  })
  await page.addInitScript(() => {
    localStorage.setItem('cookie_consent', 'declined')
    localStorage.setItem('cookie_consent_version', '2')
  })
  await signIn(page, { userId: USER_ID, eventId: EVENT_ID, roles: ['USER'] })
  await page.goto('/mk/dashboard/events/budget')

  await expect(page.getByText('Буџетот и трошоците за настанот.')).toBeVisible()
  await expect(page.locator('main')).not.toContainText('October 2023')
  await expect(page.locator('.cat-name')).toHaveText('Сала')

  // The remaining amount is readable on its dark card.
  const remaining = page.locator('.card.dark .stat-value')
  await expect(remaining).toContainText('480')
  const look = await remaining.evaluate((el) => {
    const style = getComputedStyle(el)
    return { color: style.color, background: style.backgroundColor }
  })
  expect(look.color).toBe('rgb(255, 255, 255)')
  expect(look.background).toBe('rgba(0, 0, 0, 0)')

  await page.getByRole('button', { name: 'Прегледај ги сите' }).click()
  const expense = page.getByTestId('budget-expense')
  await expect(expense).toContainText('Сала Александрија')

  // The application's own question (AppConfirm), not the browser's box.
  await expense.getByRole('button', { name: 'Избриши' }).click()
  await expect(page.getByTestId('confirm-text')).toContainText('Сала Александрија')
  await page.getByTestId('confirm-cancel').click()
  await expect(page.getByTestId('confirm-text')).toHaveCount(0)
  await page.waitForTimeout(300)
  expect(deleted).toBe(false)

  await expense.getByRole('button', { name: 'Избриши' }).click()
  await page.getByTestId('confirm-ok').click()
  await expect.poll(() => deleted).toBe(true)
})
