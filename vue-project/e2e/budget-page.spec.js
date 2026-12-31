/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'
import { budgetStub } from './support/budget.js'

/** The budget page (QA 19.12.2026), with what is planned, agreed and paid on its own since AG-91. */

const EVENT_ID = '8924484d-ff82-43f2-b8e2-405813312db9'
const item = (id, name, more) => ({ id, name, category: 'VENUE', vendorName: null, responsible: null, note: null, planned: null, agreed: null,
  dueDate: null, overdue: false, fromBooking: false, payments: [], ...more })

async function open(page, state, roles = ['USER']) {
  const answer = budgetStub(state)
  state.sent = []
  await page.route('**/v1/api/**', (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace('/v1/api', '')
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
    const body = request.postData() ? request.postDataJSON() : null
    if (request.method() !== 'GET' && path.includes('budget')) state.sent.push({ method: request.method(), path, body })
    if (path.endsWith('/events/workspace')) return json([])
    if (path === `/events/${EVENT_ID}`) return json({ id: EVENT_ID, name: 'Ана & Марко', status: 'ACTIVE', categoryType: 'WEDDING', date: '2099-06-12' })
    if (path.endsWith('/task-board/assignable')) return json({ success: true, data: [{ id: 'u', name: 'Ивана Стојанова' }] })
    return json(answer(request.method(), path, body) ?? { success: true, data: null })
  })
  await page.addInitScript(() => {
    localStorage.setItem('cookie_consent', 'declined')
    localStorage.setItem('cookie_consent_version', '2')
  })
  await signIn(page, { userId: '11111111-1111-1111-1111-111111111111', eventId: EVENT_ID, roles, packages: ['INV_PREMIUM'] })
  await page.goto(`/mk/dashboard/events/budget?eventId=${EVENT_ID}`)
}
const total = (page, name) => page.locator(`[data-sum=${name}] .stat-value`).innerText().then((text) => text.replace(/\D/g, ''))

for (const width of [1280, 375]) {
  test(`100.000 planned, 80.000 agreed, 30.000 paid: 20.000 free and 50.000 owed (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    const state = { budget: { name: 'Буџет', amount: 100000, currency: 'MKD' }, items: [
      item('sala', 'Сала Александрија', { vendorName: 'Хотел Парк', responsible: 'Ивана', planned: 60000, agreed: 60000, dueDate: '2099-06-01', payments: [{ id: 'p', kind: 'ADVANCE', amount: 30000, paidOn: '2026-12-01' }] }),
      item('foto', 'Фотограф', { category: 'PHOTOGRAPHY', planned: 20000, agreed: 20000 }),
    ] }
    await open(page, state)
    await expect(page.getByText('Што е планирано, договорено и платено за настанот.')).toBeVisible()
    expect(await total(page, 'plan')).toBe('100000')
    expect(await total(page, 'agreed')).toBe('80000')
    expect(await total(page, 'paid')).toBe('30000')
    expect(await total(page, 'left')).toBe('20000')
    expect(await total(page, 'debt')).toBe('50000')
    await expect(page.getByTestId('budget-overruns')).toHaveCount(0)
    await expect(page.getByText('претплатата за Ivy не влегуваат')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/budget-${width}.png`, fullPage: true })

    // The remaining amount is readable on its dark card.
    const look = await page.locator('.card.dark .stat-value').evaluate((el) => getComputedStyle(el).color)
    expect(look).toBe('rgb(255, 255, 255)')

    // The last payment is what was still owed, and the advance is not in it again.
    await page.locator('#budget-item-sala').getByRole('button', { name: 'Запиши уплата' }).click()
    const dialog = page.locator('.ivy-modal')
    await expect(dialog.locator('#budget-pay-amount')).toHaveValue('30000')
    if (process.env.SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.SHOTS}/budget-pay-${width}.png` }) }
    await dialog.getByRole('button', { name: 'Зачувај' }).click()
    await expect(dialog).toHaveCount(0)
    expect(await total(page, 'paid')).toBe('60000')
    expect(await total(page, 'debt')).toBe('20000')
    expect(state.sent[0].body).toMatchObject({ amount: 30000, kind: 'FINAL' })
  })

  test(`over the plan it says why, and leads to the item (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    const state = { budget: { name: 'Буџет', amount: 100000, currency: 'MKD' }, items: [item('sala', 'Сала', { planned: 60000, agreed: 75000 })] }
    await open(page, state, ['AGENCY', 'USER'])

    await page.getByRole('button', { name: 'Додај трошок' }).click()
    const dialog = page.locator('.ivy-modal')
    await dialog.locator('#budget-item-name').fill('Бенд')
    await dialog.locator('select').first().selectOption('MUSIC')
    await dialog.locator('#budget-item-agreed').fill('40000')
    await expect(dialog.locator('#budget-people option')).toHaveCount(1)
    if (process.env.SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.SHOTS}/budget-item-${width}.png` }) }
    await dialog.getByRole('button', { name: 'Зачувај' }).click()

    await expect(dialog).toHaveCount(0)
    const why = page.getByTestId('budget-overruns')
    await expect(why).toContainText('надминат за')
    await expect(why).toContainText('не беа планирани')
    expect(await total(page, 'left')).toBe('15000')
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/budget-over-${width}.png`, fullPage: true })
    await why.getByRole('button', { name: 'Бенд' }).click()
    await expect(page.locator('#budget-item-i-1')).toBeFocused()

    await page.getByRole('button', { name: 'Измени план' }).click()
    await expect(dialog.locator('input[type=number]')).toHaveValue('100000')
    await dialog.locator('input[type=number]').fill('130000')
    await dialog.getByRole('button', { name: 'Зачувај' }).click()
    await expect.poll(() => total(page, 'left')).toBe('15000')
    await expect(page.locator('[data-sum=left]')).toContainText('Нераспределен')
  })
}

test('an item is removed only after asking', async ({ page }) => {
  const state = { budget: { name: 'Буџет', amount: 600000, currency: 'MKD' }, items: [item('sala', 'Сала Александрија', { agreed: 120000 })] }
  await open(page, state)
  const row = page.getByTestId('budget-item')
  await row.getByRole('button', { name: 'Избриши' }).click()
  await expect(page.getByTestId('confirm-text')).toContainText('Сала Александрија')
  await page.getByTestId('confirm-cancel').click()
  await expect(page.getByTestId('confirm-text')).toHaveCount(0)
  await page.waitForTimeout(300)
  expect(state.sent).toHaveLength(0)

  await row.getByRole('button', { name: 'Избриши' }).click()
  await page.getByTestId('confirm-ok').click()
  await expect(row).toHaveCount(0)
})
