import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/**
 * The guest list by pages (IVA-12.4): 500 guests, a family on the page
 * border, the filters in the address.
 */

const USER_ID = '11111111-1111-1111-1111-111111111111'
const EVENT_ID = '8924484d-ff82-43f2-b8e2-405813312db9'

const guest = (id, over = {}) => ({
  id, eventId: EVENT_ID, name: `Гостин ${id}`, email: null, phoneNumber: null, note: null,
  tableNumber: null, inviteStatus: 'INVITED', isChild: false, dietaryPreferences: null, ...over,
})
const FAMILY = ['Ана', 'Марко', 'Ива'].map((name) =>
  guest(`f-${name}`, { name, householdKey: 'fam', householdName: 'Семејство Петровски', householdPrimary: name === 'Ана' }))
/** Entry 50 of the list is the family: the last one on page one. */
const ENTRIES = Array.from({ length: 498 }, (_, i) => (i === 49 ? FAMILY : [guest(`g-${i}`)]))

async function openGuests(page, search = '') {
  const asked = []
  await page.route('**/v1/api/**', (route) => {
    const url = new URL(route.request().url())
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
    if (url.pathname.endsWith('/guests/page/households')) {
      const query = Object.fromEntries(url.searchParams)
      asked.push(query)
      const text = (query.q || '').toLowerCase()
      const kept = ENTRIES.filter((entry) => entry.some((one) => one.name.toLowerCase().includes(text)))
      const at = Number(query.page) * Number(query.size)
      return json({ success: true, message: null, data: {
        content: kept.slice(at, at + Number(query.size)).flat(), page: Number(query.page), size: Number(query.size),
        totalElements: kept.flat().length, totalPages: Math.ceil(kept.length / Number(query.size)),
        totalEntries: kept.length, matches: kept.flat().filter((one) => one.name.toLowerCase().includes(text)).length,
        totals: { total: 500, confirmed: 0, pending: 500, declined: 0 },
      } })
    }
    if (url.pathname.endsWith('/events/workspace') || url.pathname.endsWith('/event-tables')) return json([])
    return json({ success: true, message: null, data: null })
  })
  await signIn(page, { userId: USER_ID, eventId: EVENT_ID, roles: ['USER'] })
  await page.goto(`/mk/dashboard/events/guests${search}`)
  return asked
}

test('500 guests come a page at a time, the family whole on the first', async ({ page }) => {
  await openGuests(page)

  await expect(page.getByTestId('guests-shown')).toHaveText('Прикажани 52 од 500 гости')
  for (const name of ['Ана', 'Марко', 'Ива']) {
    await expect(page.locator('tbody tr', { hasText: name }).first()).toBeVisible()
  }
  await page.getByTestId('guests-more').click()
  await expect(page.getByTestId('guests-shown')).toHaveText('Прикажани 102 од 500 гости')
})

test('a search asks the server, brings the family and survives a reload', async ({ page }) => {
  const asked = await openGuests(page)
  await expect(page.getByTestId('guests-shown')).toBeVisible()

  await page.locator('.filter-input').fill('Марко')
  await expect(page.getByTestId('guests-matches')).toContainText('1')
  await expect(page.locator('tbody tr', { hasText: 'Ива' })).toBeVisible()
  await expect(page.locator('tbody tr', { hasText: 'Гостин g-' })).toHaveCount(0)
  await expect(page.locator('.filter-input')).toBeFocused()
  expect(asked.at(-1)).toMatchObject({ q: 'Марко', page: '0', eventId: EVENT_ID })
  await expect(page).toHaveURL(/\/guests\?q=/)

  await page.reload()
  await expect(page.locator('.filter-input')).toHaveValue('Марко')
  await expect(page.locator('tbody tr', { hasText: 'Ива' })).toBeVisible()

  await page.locator('.filter-input').fill('нема таков')
  await expect(page.getByTestId('guests-no-match')).toBeVisible()
  await page.getByTestId('guests-clear-filters').click()
  await expect(page.getByTestId('guests-shown')).toHaveText('Прикажани 52 од 500 гости')
  await expect(page).toHaveURL(/\/guests$/)
})
