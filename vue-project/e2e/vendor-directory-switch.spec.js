import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/**
 * The public directory and the private panel are two separate things (VS-02,
 * VS-17). The menu's "Professionals" follows the directory: nobody listed, no
 * link. The panel follows the account: an approved vendor opens it, with their
 * own data, whether or not anybody is listed.
 */

const VENDOR_USER = '33333333-3333-3333-3333-333333333333'
const LISTED = { id: 'v-1', slug: 'studio-lumiere', name: 'Studio Lumière', type: 'PHOTOGRAPHY', city: 'Скопје' }
const ME = { vendorId: 'v-1', slug: LISTED.slug, name: LISTED.name, type: LISTED.type, capabilities: ['CALENDAR', 'GALLERY'], approvalStatus: 'APPROVED' }
const HOME = {
  vendor: { ...ME, id: 'v-1' }, kpis: { newInquiries: 1, awaitingReply: 1, upcomingEngagements: 0, micrositePublished: true },
  activities: [{ kind: 'INQUIRY_NEW', inquiryId: 'i-1', name: 'Ивана Петрова', date: '2027-06-12' }],
  readiness: { percent: 100, steps: [] }, upcoming: [],
}

async function stub(page, { listed }) {
  const writes = []
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route('**/v1/api/**', (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace('/v1/api', '')
    const bare = (data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) })
    const wrapped = (data) => bare({ success: true, message: null, data })
    if (request.method() !== 'GET') writes.push(`${request.method()} ${path}`)
    if (path === '/public/vendors') return wrapped({ content: listed ? [LISTED] : [], totalElements: listed ? 1 : 0 })
    if (path === '/vendor-portal/me') return bare(ME)
    if (path === '/vendor-portal/home') return wrapped(HOME)
    if (path === '/me/privileges') return wrapped([{ type: 'VENDOR', owner: true, privileges: ['vendor:overview', 'vendor:inquiries', 'vendor:calendar', 'vendor:portfolio', 'vendor:profile'] }])
    return wrapped(null)
  })
  return writes
}

for (const listed of [true, false]) {
  const directory = listed ? 'with somebody in the directory' : 'with an empty directory'

  test(`the menu follows the directory ${directory}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await stub(page, { listed })
    const asked = page.waitForResponse((response) => response.url().includes('/public/vendors'))
    await page.goto('/mk')
    await asked
    await expect(page.locator('header a[href$="/mk/vendors"]')).toHaveCount(listed ? 1 : 0)
  })

  test(`an approved vendor has their panel and their inquiry ${directory}`, async ({ page }) => {
    const writes = await stub(page, { listed })
    await signIn(page, { userId: VENDOR_USER, eventId: 'none', lang: 'mk', roles: ['VENDOR', 'USER'] })
    await page.goto('/mk/vendor')

    await expect(page).toHaveURL(/\/mk\/vendor\/home$/)
    await expect(page.getByText('Одговори на Ивана Петрова')).toBeVisible()
    // Opening the panel publishes nothing and starts no second profile.
    expect(writes.filter((call) => call.includes('vendor'))).toEqual([])
  })
}
