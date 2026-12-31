/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** The agency's bell: grouped, read per person, and a link into the right event (AG-57). */

const USER = '11111111-1111-1111-1111-111111111111'
const EVENT = '8924484d-ff82-43f2-b8e2-405813312db9'
const at = new Date(Date.now() - 5 * 60000).toISOString()
const event = { id: EVENT, name: 'Ана и Марко', categoryType: 'WEDDING', status: 'ACTIVE', date: '2027-06-12' }
const about = { eventId: EVENT, eventName: event.name }

for (const width of [1280, 375]) {
  test(`the bell groups the news and opens its event (${width})`, async ({ page }) => {
    const items = [
      { id: 'a', template: 'EVENT_WORK_GIVEN', params: about, createdAt: at, read: false, open: true },
      { id: 'b', template: 'EVENT_DATE_CHANGED', params: { ...about, date: '2027-06-19' }, createdAt: at, read: false, open: true },
      { id: 'c', template: 'APPROVAL_GIVEN', params: { ...about, title: 'Мени' }, createdAt: at, read: true, open: true },
      { id: 'd', template: 'ACCESS_GONE', params: {}, createdAt: at, read: true, open: false },
    ]
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
    await page.route('**/v1/api/**', (route) => {
      const path = new URL(route.request().url()).pathname
      const json = (data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) })
      const read = /me\/notifications\/(\w)\/read$/.exec(path)
      if (read) {
        items.find((one) => one.id === read[1]).read = true
        return route.fulfill({ status: 204 })
      }
      const unread = items.filter((one) => !one.read).length
      if (path.endsWith('/unread-count')) return json({ success: true, data: { count: unread } })
      if (path.endsWith('/me/notifications')) return json({ success: true, data: { items, total: 4, unread, page: 0, size: 20, totalPages: 1 } })
      if (path.endsWith(`/events/${EVENT}`)) return json(event)
      if (path.endsWith('/v1/api/events')) return json([event])
      if (/\/(guests|event-tables|workspace)$/.test(path)) return json([])
      return json({ success: true, message: null, data: null })
    })
    await signIn(page, { userId: USER, roles: ['USER', 'AGENCY'] })
    await page.goto('/mk/agency/settings')
    const bell = page.locator('.wbell > button')
    await bell.click()
    await expect(page.locator('.wbell-kind')).toHaveCount(4)
    await expect(page.locator('.wbell-panel')).toContainText('има нов датум: 19.06.2027')
    await expect(page.locator('.wbell-panel')).toContainText('Веќе немате пристап')
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/agency-bell-${width}.png` })
    const box = await page.locator('.wbell-panel').boundingBox()
    expect(box.x).toBeGreaterThanOrEqual(0)
    await page.getByTestId('wbell-SCHEDULE').getByTestId('wbell-open').click()
    await expect(page).toHaveURL(/\/mk\/dashboard\/events\/overview/)
    expect(items[1].read).toBe(true)
    expect(items[0].read).toBe(false)
  })
}
