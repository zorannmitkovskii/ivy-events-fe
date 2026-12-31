import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** US-09: one of a seated family of three declines; the overview, the tables and the list say the same, and what is left to correct. */
const EVENT = '34343434-3434-3434-3434-343434343434'
const TABLE = '45454545-4545-4545-4545-454545454545'

test('a declined member is pointed at until their place is freed, and nobody is counted twice', async ({ page }) => {
  const guests = [['g-1', 'Ана'], ['g-2', 'Марко'], ['g-3', 'Миа']].map(([id, name]) => ({
    id, name, isChild: name === 'Миа', numOfGuests: 1, tableNumber: TABLE, inviteStatus: name === 'Марко' ? 'DECLINED' : 'CONFIRMED',
    householdKey: 'petrovi', householdName: 'Петрови',
  }))
  const count = (status) => guests.filter((g) => g.inviteStatus === status).length
  const json = (body) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route('**/v1/api/**', (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname.replace('/v1/api', '')
    const seated = guests.filter((g) => g.tableNumber)
    if (path === `/events/${EVENT}`) return route.fulfill(json({ id: EVENT, name: 'Ана & Марко', categoryType: 'WEDDING', status: 'ACTIVE', date: '2099-06-12' }))
    if (path === '/events') return route.fulfill(json([{ id: EVENT, categoryType: 'WEDDING', status: 'ACTIVE' }]))
    if (path.endsWith('/add-ons')) return route.fulfill(json({ success: true, data: { packages: ['INV_PREMIUM'], hasGallery: true, onSale: [], owned: [] } }))
    if (path === '/event-tables') {
      return route.fulfill(json([{ id: TABLE, title: 'Маса 1', maxGuest: 4, assignedGuests: seated.length, declinedGuests: seated.filter((g) => g.inviteStatus === 'DECLINED').length }]))
    }
    if (path === '/guests/perTable') {
      const table = url.searchParams.get('tableId')
      return route.fulfill(json(guests.filter((g) => (table ? g.tableNumber === table : !g.tableNumber))))
    }
    if (path === '/guests/g-2/table-number') { guests[1].tableNumber = route.request().postDataJSON().tableNumber; return route.fulfill(json(guests[1])) }
    if (path === '/guests/count') return route.fulfill(json({ total: 3, adults: 2, children: 1 }))
    if (path === '/guests/status') return route.fulfill(json({ confirmed: count('CONFIRMED'), declined: count('DECLINED'), awaitingReply: 0, notInvited: 0 }))
    return route.fulfill(json({ success: true, data: null }))
  })
  await signIn(page, { userId: '12121212-1212-1212-1212-121212121212', eventId: EVENT, roles: ['USER'], packages: ['INV_PREMIUM'] })

  const card = page.locator('.card', { has: page.locator('.mini-stats') })
  await page.goto('/mk/dashboard/events/overview')
  await expect(page.getByTestId('overview-to-free')).toHaveText('1 лице што не доаѓа сè уште има место на маса.')
  await expect(card.locator('.mini-stat-num')).toHaveText(['3', '0', '1'])

  await page.getByTestId('overview-to-free').click()
  await expect(page.getByTestId('table-declined')).toHaveText('1 не доаѓа')
  await page.getByTestId('to-free').getByRole('button', { name: 'Маса 1 (1)' }).click()
  const row = page.locator('tr', { hasText: 'Марко' })
  await expect(row).toContainText('Не доаѓа')
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT })
  await row.locator('select').selectOption('unassigned')

  await expect(page.getByTestId('to-free')).toHaveCount(0)
  await expect(page.locator('.item', { hasText: 'Маса 1' })).toContainText('2/4')
  await page.reload()
  await expect(page.locator('.item', { hasText: 'Маса 1' })).toContainText('2/4')
  await expect(page.locator('.item', { hasText: 'Нераспределени' })).toContainText('0 гости')
  await page.goto('/mk/dashboard/events/overview')
  await expect(card.locator('.mini-stat-num')).toHaveText(['2', '0', '1'])
})
