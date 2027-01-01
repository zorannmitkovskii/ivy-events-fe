/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** AUI-02: one table for the administrator's lists, on a phone, by keyboard and with long names. The API is stubbed. */

const LONG = 'Свадба на Александра-Марија Стојановска-Петровска и Константин Христијан Димитријевски во Охрид'
const EVENTS = [
  { id: '11111111-aaaa-bbbb-cccc-000000000001', name: LONG, categoryType: 'WEDDING', date: '2027-06-12', status: 'ACTIVE' },
  { id: '11111111-aaaa-bbbb-cccc-000000000002', name: 'Крштевка на Ева', categoryType: 'BAPTISM', date: '2026-05-01', status: 'DRAFT' },
  { id: '11111111-aaaa-bbbb-cccc-000000000003', name: 'Ана и Марко', categoryType: 'WEDDING', date: null, status: 'PENDING' },
]
const pageOf = (content) => ({ content, totalElements: content.length, totalPages: 1, number: 0, size: 10 })

async function open(page, answer = (route) => route.fulfill({ json: pageOf(EVENTS) })) {
  await signIn(page, { userId: '11111111-1111-1111-1111-111111111111', roles: ['ADMIN'] })
  await page.route('**/v1/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    if (/\/events\/[^/]+\/admin-detail$/.test(path)) return route.fulfill({ json: { ...EVENTS[0], packages: [], storageUsedFormatted: '0 B' } })
    if (/\/events(\/page)?$/.test(path)) return answer(route)
    return route.fulfill({ contentType: 'application/json', body: '[]' })
  })
  await page.goto('/mk/admin/events')
}
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const shot = (page, name) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true })

for (const width of [390, 768, 1440]) {
  test(`the events at ${width}px: nothing runs off the page`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await open(page)
    const row = page.locator('[data-row]').first()
    await expect(row).toContainText(LONG)
    await expect(row).toContainText('Активен')
    await expect(row.getByTestId('row-details')).toBeVisible()
    await expect(row).not.toContainText(EVENTS[0].id)
    expect(await overflow(page)).toBeLessThanOrEqual(0)
    expect((await row.boundingBox()).height).toBeGreaterThanOrEqual(52)
    await shot(page, `aui02-events-${width}`)
  })
}

test('at 200% zoom the page still fits', async ({ page }) => {
  await page.setViewportSize({ width: 720, height: 450 })
  await open(page)
  await expect(page.locator('[data-row]')).toHaveCount(3)
  expect(await overflow(page)).toBeLessThanOrEqual(0)
})

test('by keyboard: details, the menu, Escape and back to the same button', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page)
  const row = page.locator('[data-row]').nth(1)
  const details = row.getByTestId('row-details')
  const more = row.getByTestId('row-menu')
  await details.focus()
  await page.keyboard.press('Tab')
  await expect(more).toBeFocused()
  await page.keyboard.press('Enter')
  const items = page.getByRole('menu').getByRole('menuitem')
  await expect(items).toHaveCount(3)
  await expect(items.first()).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(items.nth(1)).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('menu')).toHaveCount(0)
  await expect(more).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Enter')
  const panel = page.locator('.ivy-overlay--side [role=dialog]')
  await expect(panel).toContainText(EVENTS[1].id)
  await page.keyboard.press('Escape')
  await expect(panel).toHaveCount(0)
  await expect(details).toBeFocused()
})

test('on a phone the details carry the code and every action', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page)
  await page.locator('[data-row]').nth(1).getByTestId('row-details').click()
  const panel = page.locator('.ivy-overlay--side [role=dialog]')
  await expect(panel).toContainText(EVENTS[1].id)
  await expect(panel.getByRole('button', { name: 'Избриши' })).toBeVisible()
  expect((await panel.boundingBox()).width).toBe(390)
  await shot(page, 'aui02-details-390')
})

test('loading, a failure with another try, and an empty list', async ({ page }) => {
  let state = 'down'
  let release
  await open(page, async (route) => {
    if (state === 'down') return route.fulfill({ status: 500, json: {} })
    await new Promise((resolve) => { release = resolve })
    return route.fulfill({ json: pageOf([]) })
  })
  await expect(page.getByTestId('table-failed')).toBeVisible()
  state = 'slow'
  await page.getByRole('button', { name: 'Обиди се повторно' }).click()
  await expect(page.locator('.admin-table__state')).toBeVisible()
  await expect.poll(() => typeof release).toBe('function')
  release()
  await expect(page.getByTestId('table-empty')).toBeVisible()
})

// The same table on the other two lists.

const USERS = [{ id: 'u-1', firstName: 'Александра-Марија', lastName: 'Стојановска-Петровска', email: 'aleksandra.marija.stojanovska-petrovska@primer.mk', roles: ['USER'], packages: ['INV_PRO'], active: true }]
const PAYMENTS = [
  { id: 'p-1', status: 'SUCCESS', provider: 'CPAY', providerOrderRef: 'ORD-1', customerEmail: 'aleksandra.marija.stojanovska-petrovska@primer.mk', packageType: 'INV_PRO', amount: 4999, currency: 'MKD', createdAt: '2026-12-30T10:00:00Z', paidAt: '2026-12-30T10:01:00Z' },
  { id: 'p-2', status: 'FAILED', provider: 'CPAY', providerOrderRef: 'ORD-2', customerEmail: 'ana@primer.mk', packageType: 'INV_PRO', amount: 12490.5, currency: 'MKD', createdAt: '2026-12-30T09:00:00Z' },
]

for (const [screen, code] of [['users', 'u-1'], ['payments', 'ORD-1']]) {
  for (const width of [390, 768, 1440]) {
    test(`${screen} at ${width}px: the row fits, the code is in the details`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await signIn(page, { userId: '11111111-1111-1111-1111-111111111111', roles: ['ADMIN'] })
      await page.route('**/v1/api/**', async (route) => {
        const path = new URL(route.request().url()).pathname
        if (path.endsWith('/admin/users/page')) return route.fulfill({ json: { items: USERS, nextFirst: 1, hasMore: false } })
        if (path.endsWith('/admin/payments')) return route.fulfill({ json: { success: true, data: { content: PAYMENTS, totalElements: 2, totalPages: 1 } } })
        return route.fulfill({ contentType: 'application/json', body: '[]' })
      })
      await page.goto(`/mk/admin/${screen}`)
      const row = page.locator('[data-row]').first()
      await expect(row).not.toContainText(code)
      expect(await overflow(page)).toBeLessThanOrEqual(0)
      await shot(page, `aui02-${screen}-${width}`)
      await row.getByTestId('row-details').click()
      await expect(page.locator('.ivy-overlay--side [role=dialog]')).toContainText(code)
      await page.keyboard.press('Escape')
      await expect(row.getByTestId('row-details')).toBeFocused()
    })
  }
}
