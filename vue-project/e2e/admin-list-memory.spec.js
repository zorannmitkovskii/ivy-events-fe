import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** AUI-04: a list is found as it was left, a decision leads to the next request, and a second Enter decides nothing. The API is stubbed. */

const ADMIN = '11111111-1111-1111-1111-111111111111'
const agency = (n, more) => ({ id: `a-${n}`, name: `Агенција ${n}`, ownerName: `Сопственик ${n}`, ownerEmail: `s${n}@primer.mk`, ownerVerified: true, status: 'PENDING', country: 'MK', createdAt: '2026-12-30T10:00:00Z', ...more })
const vendor = (n) => ({ id: `v-${n}`, name: `Добавувач ${n}`, type: 'MUSIC', city: 'Скопје', completeness: 90, hasOwner: true, emailVerified: true, fields: [], values: {}, media: [] })

async function open(page, handlers) {
  const asked = []
  await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
  await signIn(page, { userId: ADMIN, roles: ['ADMIN'] })
  await page.route('**/v1/api/**', (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname.replace('/v1/api', '')
    asked.push({ method: route.request().method(), path, query: Object.fromEntries(url.searchParams) })
    const answer = handlers(path, url.searchParams, route.request())
    return route.fulfill({ json: answer === undefined ? [] : answer })
  })
  return asked
}

/** 22 applications, twenty a page. */
function agencies() {
  const waiting = Array.from({ length: 22 }, (_, n) => agency(n + 1))
  return (path, query, request) => {
    const decided = path.match(/^\/admin\/agencies\/(a-\d+)\/(approve|reject)$/)
    if (decided && request.method() === 'POST') { waiting.splice(waiting.findIndex((one) => one.id === decided[1]), 1); return { success: true, data: null } }
    if (path === '/admin/agencies/registry/page') {
      const at = Number(query.get('page') || 0)
      return { success: true, data: { content: waiting.slice(at * 20, at * 20 + 20), totalElements: waiting.length, totalPages: Math.ceil(waiting.length / 20), page: at, size: 20, counts: { pending: waiting.length, active: 3, suspended: 0, rejected: 0 } } }
    }
  }
}

test('agencies: three decisions in a row by Enter, and the emptied second page returns to the first', async ({ page }) => {
  const asked = await open(page, agencies())
  await page.goto('/mk/admin/organizers?page=2')
  const rows = page.locator('tbody tr')
  const posts = () => asked.filter((one) => one.method === 'POST' && one.path.includes('/admin/agencies/')).map((one) => one.path.split('/').at(-2))
  await expect(rows).toHaveCount(2)

  await rows.first().getByTestId('approve').focus()
  await page.keyboard.press('Enter')
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toBeFocused()
  // Enter again, out of habit.
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  expect(posts()).toEqual(['a-21'])

  await rows.first().getByTestId('approve').focus()
  await page.keyboard.press('Enter')
  await expect(rows).toHaveCount(20)
  await expect(page).not.toHaveURL(/page=/)
  await rows.first().getByTestId('approve').press('Enter')
  await expect(rows).toHaveCount(19)
  await expect(rows.first()).toContainText('Агенција 2')
  await expect(rows.first()).toBeFocused()
  expect(posts()).toEqual(['a-21', 'a-22', 'a-1'])
})

test('agencies: a reload, Back and the menu keep the card and the search, and the search is never in the address', async ({ page }) => {
  const asked = await open(page, agencies())
  const last = () => asked.filter((one) => one.path === '/admin/agencies/registry/page').at(-1).query
  await page.goto('/mk/admin/organizers')
  await page.getByTestId('tab-ALL').click()
  await page.getByRole('searchbox').last().fill('ana@primer.mk')
  await expect.poll(() => last().q).toBe('ana@primer.mk')
  await expect(page).toHaveURL(/organizers\?status=ALL$/)

  await page.reload()
  await expect(page.getByTestId('tab-ALL')).toHaveAttribute('aria-selected', 'true')
  await expect.poll(() => last().q).toBe('ana@primer.mk')

  await page.goto('/mk/admin/audit-log')
  await page.goBack()
  await expect.poll(() => last().q).toBe('ana@primer.mk')
  await page.goto('/mk/admin/audit-log')
  await page.goto('/mk/admin/organizers')
  await expect(page.getByTestId('tab-ALL')).toHaveAttribute('aria-selected', 'true')

  // A link that names its own card is followed without the old search.
  await page.goto('/mk/admin/organizers?status=PENDING')
  await expect(page.getByTestId('tab-PENDING')).toHaveAttribute('aria-selected', 'true')
  await expect.poll(() => last().q).toBe(undefined)
})

test('users: the role and the search come back for the same account, and not for one with other roles', async ({ page }) => {
  const asked = await open(page, (path) => (path === '/admin/users/page' ? { items: [{ id: 'u-1', firstName: 'Ана', lastName: 'А', email: 'ana@primer.mk', roles: ['USER'] }], nextFirst: 1, hasMore: false } : undefined))
  const last = () => asked.filter((one) => one.path === '/admin/users/page').at(-1).query
  await page.goto('/mk/admin/users')
  await page.locator('main select').first().selectOption('USER')
  await page.locator('main').getByRole('searchbox').fill('ana@primer.mk')
  await expect.poll(() => last().search).toBe('ana@primer.mk')
  await expect(page).toHaveURL(/users\?role=USER$/)
  await page.goto('/mk/admin/audit-log')
  await page.goto('/mk/admin/users')
  await expect.poll(() => last()).toMatchObject({ role: 'USER', search: 'ana@primer.mk' })

  await signIn(page, { userId: ADMIN, roles: ['ADMIN', 'AGENCY'] })
  await page.goto('/mk/admin/audit-log')
  await page.goto('/mk/admin/users')
  await expect(page.locator('[data-row]')).toHaveCount(1)
  expect(last().role).toBeUndefined()
  expect(last().search).toBeUndefined()
})

test('approvals: the next vendor is read after a decision, and the tab is kept', async ({ page }) => {
  let waiting = [vendor(1), vendor(2)]
  const asked = await open(page, (path, query, request) => {
    if (request.method() === 'POST' || request.method() === 'PUT') { waiting = waiting.slice(1); return { success: true, data: null } }
    if (path.includes('draft')) return { success: true, data: [] }
    if (query.get('status') === 'SUBMITTED' || /vendor.*(queue|applications)/.test(path)) return { success: true, data: waiting }
  })
  await page.goto('/mk/admin/vendor-queue')
  await expect(page.locator('.applications > li')).toHaveCount(2)
  await page.locator('.applications .btn').first().press('Enter')
  await expect(page.locator('.applications > li')).toHaveCount(1)
  await expect(page.getByRole('heading', { name: 'Добавувач 2' })).toBeFocused()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  expect(asked.filter((one) => ['POST', 'PUT'].includes(one.method) && one.path.includes('vendor'))).toHaveLength(1)
})
