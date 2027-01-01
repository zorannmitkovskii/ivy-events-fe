/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** AUI-03: a payment beside its list: one order, its attempts, the audit log and back. The API is stubbed. */

const PAID = '22222222-0000-0000-0000-000000000030'
const FAILED = '22222222-0000-0000-0000-000000000031'
const row = (n, more = {}) => ({
  id: `22222222-0000-0000-0000-0000000000${n}`, status: 'SUCCESS', provider: 'CPAY', providerOrderRef: `ORD${n}`, providerTransactionRef: `R77${n}`,
  customerEmail: `kupuvac${n}@primer.mk`, packageType: 'INV_PRO', bought: ['INV_PRO'], amount: 4999, currency: 'MKD',
  createdAt: '2026-12-30T10:00:00+01:00', paidAt: '2026-12-30T10:02:00+01:00', ...more,
})
const HISTORY = {
  activation: 'DONE',
  attempts: [{ id: FAILED, reference: 'ORD31', provider: 'CPAY', status: 'FAILED' }, { id: PAID, reference: 'ORD30', provider: 'CPAY', status: 'SUCCESS' }],
  timeline: [
    { at: '2026-12-30T09:50:00+01:00', attempt: 1, from: null, to: 'PENDING', reason: null },
    { at: '2026-12-30T09:52:00+01:00', attempt: 1, from: 'PENDING', to: 'FAILED', reason: null },
    { at: '2026-12-30T10:00:00+01:00', attempt: 2, from: null, to: 'PENDING', reason: null },
    { at: '2026-12-30T10:02:00+01:00', attempt: 2, from: 'PENDING', to: 'SUCCESS', reason: null },
  ],
}

for (const width of [1366, 390]) {
  test(`from page 2 of "paid": the attempts, the audit log, Back and close (${width}px)`, async ({ page }) => {
    const seen = { lists: [], audit: [], writes: [] }
    let down = true
    await page.setViewportSize({ width, height: 860 })
    await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
    await signIn(page, { userId: '11111111-1111-1111-1111-111111111111', roles: ['ADMIN'] })
    await page.route('**/v1/api/**', (route) => {
      const url = new URL(route.request().url())
      const path = url.pathname
      const ok = (data) => route.fulfill({ json: { success: true, data } })
      if (route.request().method() !== 'GET') seen.writes.push(path)
      if (path.endsWith('/history')) { if (down) { down = false; return route.fulfill({ status: 500, json: {} }) } return ok(HISTORY) }
      if (path.endsWith('/admin/payments')) {
        seen.lists.push(Object.fromEntries(url.searchParams))
        const second = url.searchParams.get('page') === '1'
        return ok({ content: second ? [row(29), row(30), row(32, { providerTransactionRef: null })] : Array.from({ length: 25 }, (_, n) => row(40 + n)), totalElements: 28 })
      }
      if (path.endsWith('/admin/audit')) { seen.audit.push(Object.fromEntries(url.searchParams)); return ok({ content: [], page: 0, totalPages: 0, totalElements: 0 }) }
      return ok([])
    })
    await page.goto('/mk/admin/payments?status=SUCCESS&page=2')

    await page.locator(`[data-row="${PAID}"]`).getByTestId('row-details').click()
    const panel = page.getByRole('dialog')
    await panel.getByRole('button', { name: 'Обиди се повторно' }).click()
    await expect(panel.getByTestId('counts')).toHaveText('Обиди: 2 · Уплати: 1')
    await expect(panel.getByTestId('activation')).toHaveText('Вклучено, еднаш')
    await expect(panel.getByTestId('timeline').locator('li')).toHaveText([/Обид 1: Започнат/, /Обид 1: Неуспешно/, /Обид 2: Започнат/, /Обид 2: Успешно/])
    if (width < 600) expect((await panel.boundingBox()).width).toBe(width)
    await panel.getByTestId('copy-external').click()
    await expect(panel.getByTestId('copied')).not.toBeEmpty()
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/aui03-${width}.png` })

    await panel.getByTestId('payment-audit').click()
    await expect(page).toHaveURL(/\/admin\/audit-log/)
    await expect.poll(() => seen.audit.at(-1)).toMatchObject({ entityType: 'Payment', entityId: PAID })
    await page.goBack()
    await expect(page.getByTestId('counts')).toBeVisible()
    expect(seen.lists.at(-1)).toMatchObject({ status: 'SUCCESS', page: '1' })

    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.locator(`[data-row="${PAID}"]`).getByTestId('row-details')).toBeFocused()
    await expect(page).toHaveURL(/status=SUCCESS&page=2$/)

    // A paid one without a reference says so.
    await page.locator('[data-row]').last().getByTestId('row-details').click()
    await expect(page.getByTestId('cpay-ref-missing')).toHaveText('Без референца: провери во cPay')
    expect(seen.writes.filter((path) => path.includes('payments'))).toEqual([])
  })
}
