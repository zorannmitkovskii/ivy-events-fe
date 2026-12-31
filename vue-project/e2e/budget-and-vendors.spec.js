import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** US-11: 50.000 planned and 10.000 paid is 40.000 on both screens; "Vendors" with an empty directory leads back to this event. */
const EVENT = '78787878-7878-7878-7878-787878787878'

async function open(page, path, { broken = false } = {}) {
  const state = { budget: null, expenses: [], refuse: false, broken }
  const json = (body, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route('**/v1/api/**', (route) => {
    const request = route.request()
    const url = new URL(request.url()).pathname.replace('/v1/api', '')
    const method = request.method()
    if (url === `/events/${EVENT}`) return route.fulfill(json({ id: EVENT, name: 'Ана & Марко', categoryType: 'WEDDING', status: 'ACTIVE', date: '2099-06-12', currency: 'MKD' }))
    if (url === '/events') return route.fulfill(json([{ id: EVENT, categoryType: 'WEDDING', status: 'ACTIVE' }]))
    if (url.endsWith('/add-ons')) return route.fulfill(json({ success: true, data: { packages: ['INV_PREMIUM'], hasGallery: true, onSale: [], owned: [] } }))
    if (url === '/public/vendors') return route.fulfill(json({ success: true, data: { content: [], totalElements: 0 } }))
    if (url === '/budgets' && method === 'POST') { state.budget = request.postDataJSON(); return route.fulfill(json({ id: 'b-1' })) }
    if (url === '/budgets/summary') {
      if (state.broken) return route.fulfill(json({ success: false, message: 'x' }, 500))
      if (!state.budget) return route.fulfill({ status: 200, body: '' })
      const spent = state.expenses.reduce((sum, e) => sum + e.amount, 0)
      return route.fulfill(json({
        id: 'b-1', name: state.budget.name, amount: state.budget.amount, remainAmount: state.budget.amount - spent, currency: state.budget.currency,
        expensesByCategory: spent ? [{ category: 'VENUE', totalAmount: spent, expenses: state.expenses }] : [],
      }))
    }
    if (url === '/expenses' && method === 'POST') {
      if (state.refuse) return route.fulfill(json({ success: false, message: 'Трошокот не се зачува', data: { message: 'Трошокот не се зачува' } }, 422))
      state.expenses.push({ id: `e-${state.expenses.length}`, ...request.postDataJSON() })
      return route.fulfill(json({ id: 'e' }))
    }
    if (method === 'DELETE' && url.startsWith('/expenses/')) { state.expenses.pop(); return route.fulfill({ status: 204, body: '' }) }
    return route.fulfill(json({ success: true, data: null }))
  })
  await signIn(page, { userId: '12121212-1212-1212-1212-121212121212', eventId: EVENT, roles: ['USER'], packages: ['INV_PREMIUM'] })
  await page.goto(path)
  return state
}

/** Digits only: the grouping sign is the browser's. */
const digits = (locator) => locator.innerText().then((text) => text.replace(/\D/g, ''))

test('one paid expense leaves 40.000 on the details and on the overview; removing it brings the 50.000 back', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const state = await open(page, '/mk/dashboard/events/budget')
  const dialog = page.getByRole('dialog')

  await page.getByRole('button', { name: 'Креирај буџет' }).first().click()
  await dialog.locator('input').first().fill('Буџет')
  await dialog.locator('input[type=number]').fill('50000')
  await dialog.getByRole('button', { name: 'Зачувај' }).click()
  await expect(page.locator('.card.dark .stat-value')).toBeVisible()

  await page.getByRole('button', { name: 'Додај трошок' }).click()
  await dialog.locator('select').selectOption('VENUE')
  await dialog.locator('input.input:not([type=number])').nth(1).fill('Сала')
  await dialog.locator('input[type=number]').fill('10000')
  state.refuse = true
  await dialog.getByRole('button', { name: 'Зачувај' }).click()
  await expect(dialog.getByRole('alert')).toBeVisible()
  await expect(dialog.locator('input[type=number]')).toHaveValue('10000')
  state.refuse = false
  await dialog.getByRole('button', { name: 'Зачувај' }).click()
  await expect(dialog).toHaveCount(0)

  expect(await digits(page.locator('.card.dark .stat-value'))).toBe('40000')
  await expect(page.locator('.progress-cell .percent')).toHaveText('20%')
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, fullPage: true })

  await page.goto('/mk/dashboard/events/overview')
  const card = page.locator('.card', { has: page.locator('.budget-bars') })
  await expect(card.locator('.bb-label').first()).toHaveText('Сала')
  expect(await digits(card.locator('.budget-big'))).toBe('10000')
  expect(await digits(card.locator('.bb-val').last())).toBe('40000')

  await card.getByRole('link').click()
  await page.getByRole('button', { name: 'Прегледај ги сите' }).click()
  await page.getByTestId('budget-expense').getByRole('button', { name: 'Избриши' }).click()
  await page.getByTestId('confirm-ok').click()
  await expect.poll(() => digits(page.locator('.card.dark .stat-value'))).toBe('50000')
})

test('a budget that did not load is not offered to be made again', async ({ page }) => {
  const state = await open(page, '/mk/dashboard/events/budget', { broken: true })
  await expect(page.getByTestId('budget-load-failed')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Креирај буџет' })).toHaveCount(0)
  state.broken = false
  state.budget = { name: 'Буџет', amount: 50000, currency: 'MKD' }
  await page.getByRole('button', { name: 'Обиди се повторно' }).click()
  await expect(page.locator('.card.dark .stat-value')).toBeVisible()
})

test('with nobody in the directory, vendors lead back to the same event', async ({ page }) => {
  await open(page, '/mk/dashboard/events/quotes')
  for (const path of ['/mk/dashboard/events/quotes', '/mk/vendors']) {
    await page.goto(path)
    const back = page.locator('main, .directory').getByRole('link', { name: 'Назад кон настанот' }).first()
    await expect(back).toBeVisible()
    await expect(page.getByRole('link', { name: /Отвори профил/ })).toHaveCount(0)
    await back.click()
    await expect(page).toHaveURL(/\/dashboard\/events\/overview$/)
    await expect(page.getByText('Ана & Марко').first()).toBeVisible()
  }
})
