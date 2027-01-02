import { test, expect } from '@playwright/test'
import { fakeToken } from './support/session.js'

/**
 * Several paid events in one profile (ST-03): the screens show what was bought for the event that
 * is open, after a switch, a refresh, in two tabs and after signing in again. The token carries the
 * packages of all of them, so it must not be what decides.
 */
const BUYER = '11111111-1111-1111-1111-111111111111'
const EMPTY = '99999999-9999-9999-9999-999999999999'
const event = (n, name, categoryType = 'WEDDING') => ({ id: `aaaaaaaa-0000-0000-0000-00000000000${n}`, name, categoryType, status: 'ACTIVATED', date: '2027-09-12' })
const PREMIUM = event(1, 'Свадба Премиум')
const BASIC = event(2, 'Свадба Основен')
const PRO = event(3, 'Свадба Про')
const has = (packages, hasGallery, hasPlanning, hasManagement, hasInvitationExtras) =>
  ({ packages, hasGallery, hasPlanning, hasManagement, hasInvitationExtras, onSale: [], owned: [], services: [] })
const RIGHTS = {
  [PREMIUM.id]: has(['INV_PREMIUM'], true, true, true, true),
  [BASIC.id]: has(['INV_BASIC'], false, false, false, false),
  [PRO.id]: has(['INV_PRO'], false, true, false, true),
}
/** What the screens must show: gallery in the menu, tables open, budget open. */
const EXPECTED = { [PREMIUM.id]: [true, true, true], [BASIC.id]: [false, false, false], [PRO.id]: [false, true, false] }
const ALL = [PREMIUM, BASIC, PRO]

/** @param slow the event whose rights come late */
async function server(page, { slow = '' } = {}) {
  await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'rejected'); localStorage.setItem('lang', 'mk') })
  await page.route('**/v1/api/**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace('/v1/api', '')
    const token = (await request.headerValue('authorization'))?.split('.')[1]
    const mine = token && JSON.parse(atob(token.replace(/-/g, '+').replace(/_/g, '/'))).sub === BUYER
    const send = (json, status = 200) => route.fulfill({ status, json }).catch(() => {})
    const ok = (data) => send({ success: true, message: null, data })
    if (path === '/events/workspace') return ok(mine ? ALL.map((one) => ({ event: one, pinned: false })) : [])
    if (path === '/events') return send(mine ? ALL : [])
    const [, id, rest] = path.match(/^\/events\/([0-9a-f-]{36})(\/.*)?$/) || []
    if (id && !mine) return send({ success: false, status: 403 }, 403)
    if (id && !rest) return send(ALL.find((one) => one.id === id))
    if (rest === '/add-ons') {
      if (id === slow) await new Promise((done) => setTimeout(done, 1500))
      return ok(RIGHTS[id])
    }
    if (/\/guests\/page/.test(path)) return ok({ content: [], page: 0, size: 25, totalElements: 0, totalPages: 0 })
    return send([])
  })
}

/** Through the sign-in form: that is where what the last person left in the browser is dropped. */
async function enter(page, sub) {
  const token = fakeToken({ sub, roles: ['USER'], packages: sub === BUYER ? ['INV_PREMIUM', 'INV_PRO', 'INV_BASIC'] : [] })
  await page.route('**/public/users/login', (route) => route.fulfill({ json: { access_token: token, refresh_token: 'refresh-not-used' } }))
  await page.goto('/mk/faq')
  await page.evaluate(() => { for (const key of ['access_token', 'refresh_token']) localStorage.removeItem(key) })
  await page.goto('/mk/auth/login')
  await page.locator('input[type="email"]').fill('proba@example.com')
  await page.locator('input[type="password"]').fill('samo-za-proba')
  await page.locator('input[type="password"]').press('Enter')
  await expect(page).not.toHaveURL(/auth\/login/)
}

const open = (page, path, one) => page.goto(`/mk/dashboard/events/${path}${one ? `?eventId=${one.id}` : ''}`)
async function switchTo(page, one) {
  await page.getByRole('button', { name: /Промени настан/i }).click()
  await page.getByRole('button', { name: one.name }).click()
  await expect(page.locator('.ctx')).toContainText(one.name)
}

/** Reads the menu and the two screens for the event that is open, without naming it in the address. */
async function seen(page) {
  const answer = page.waitForResponse((response) => response.url().includes('/add-ons'))
  await open(page, 'tables')
  await answer
  const notice = page.getByTestId('planning-notice')
  await expect(page.locator('main').getByRole('heading').first()).toBeVisible()
  await page.waitForTimeout(300)
  const gallery = await page.locator('nav.snav .snav-label', { hasText: /^Галерија$/ }).count() > 0
  const tables = await notice.count() === 0
  const again = page.waitForResponse((response) => response.url().includes('/add-ons'))
  await open(page, 'budget')
  await again
  await expect(page.locator('main').getByRole('heading').first()).toBeVisible()
  await page.waitForTimeout(300)
  return [gallery, tables, await notice.count() === 0]
}

test('every event shows its own rights after a switch, there and back', async ({ page }, info) => {
  await server(page)
  await enter(page, BUYER)
  await open(page, 'overview', PREMIUM)
  await expect(page.locator('.ctx')).toContainText(PREMIUM.name)
  const matrix = {}
  for (const one of [PREMIUM, BASIC, PRO, PREMIUM]) {
    if (!(await page.locator('.ctx').innerText()).includes(one.name)) await switchTo(page, one)
    matrix[one.name] = await seen(page)
    expect(matrix[one.name], one.name).toEqual(EXPECTED[one.id])
  }
  await info.attach('matrix', { body: JSON.stringify(matrix), contentType: 'application/json' })
})

test('the rights stay with the event after a refresh and after signing in again', async ({ page }) => {
  await server(page)
  await enter(page, BUYER)
  await open(page, 'overview', BASIC)
  await expect(page.locator('.ctx')).toContainText(BASIC.name)
  await page.reload()
  await expect(page.locator('.ctx')).toContainText(BASIC.name)
  expect(await seen(page)).toEqual(EXPECTED[BASIC.id])
  await enter(page, BUYER)
  await open(page, 'overview', PREMIUM)
  await expect(page.locator('.ctx')).toContainText(PREMIUM.name)
  expect(await seen(page)).toEqual(EXPECTED[PREMIUM.id])
})

test('two tabs: each keeps the rights of its own event', async ({ context }) => {
  const [first, second] = [await context.newPage(), await context.newPage()]
  await server(first)
  await server(second)
  await enter(first, BUYER)
  await open(first, 'overview', PREMIUM)
  await expect(first.locator('.ctx')).toContainText(PREMIUM.name)
  await open(second, 'overview', BASIC)
  await expect(second.locator('.ctx')).toContainText(BASIC.name)
  expect(await seen(first)).toEqual(EXPECTED[PREMIUM.id])
  expect(await seen(second)).toEqual(EXPECTED[BASIC.id])
  await first.reload()
  expect(await seen(first)).toEqual(EXPECTED[PREMIUM.id])
})

for (const from of ['overview', 'packages']) {
  test(`the slow rights of Premium do not open Basic, switched on ${from}`, async ({ page }) => {
    await server(page, { slow: PREMIUM.id })
    await enter(page, BUYER)
    await open(page, from, PREMIUM)
    await switchTo(page, BASIC)
    await page.waitForTimeout(2000)
    await expect(page.locator('nav.snav .snav-label', { hasText: /^Галерија$/ })).toHaveCount(0)
    await page.locator('nav.snav a[href*="/dashboard/events/budget"]').first().click()
    await expect(page.getByTestId('planning-notice').first()).toBeVisible()
  })
}

test('the next person in the same browser has nothing of the buyer', async ({ page }) => {
  await server(page)
  await enter(page, BUYER)
  await open(page, 'overview', PREMIUM)
  await expect(page.locator('.ctx')).toContainText(PREMIUM.name)
  await enter(page, EMPTY)
  await open(page, 'overview')
  await expect(page.locator('main').getByRole('link', { name: 'Креирај настан' })).toBeVisible()
  for (const one of ALL) await expect(page.locator('body')).not.toContainText(one.name)
  await expect(page.locator('nav.snav .snav-label', { hasText: /^Галерија$/ })).toHaveCount(0)
})
