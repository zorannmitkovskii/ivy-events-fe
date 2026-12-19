import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/**
 * The open event reaches every dashboard page.
 *
 * <p>On production these pages asked the API for eventId=null and showed
 * "eventId не е валиден идентификатор: null": they read the event from the user
 * record, which never carries one, instead of the event open in the dashboard.
 */

const USER_ID = '11111111-1111-1111-1111-111111111111'
const EVENT_ID = '8924484d-ff82-43f2-b8e2-405813312db9'

const PAGES = ['catering', 'announcements', 'contributions', 'approvals', 'post-event', 'check-in']

for (const name of PAGES) {
  test(`/mk/dashboard/events/${name} asks the API about the open event`, async ({ page }) => {
    const urls = []
    await page.route('**/v1/api/**', (route) => {
      urls.push(route.request().url())
      const path = new URL(route.request().url()).pathname
      // The workspace list is a bare array; everything else is the usual envelope.
      const body = path.endsWith('/events/workspace') || path.endsWith('/events')
        ? []
        : { success: true, message: null, data: null }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
    })
    await signIn(page, { userId: USER_ID, eventId: EVENT_ID, roles: ['USER'] })

    await page.goto(`/mk/dashboard/events/${name}`)
    await expect(page.locator('main')).toBeVisible()
    await expect.poll(() => urls.some((u) => u.includes(EVENT_ID))).toBe(true)

    const withNull = urls.filter((u) => /[=/]null(?:[&/?]|$)/.test(u))
    expect(withNull).toEqual([])
    await expect(page.getByText('не е валиден идентификатор')).toHaveCount(0)
  })
}
