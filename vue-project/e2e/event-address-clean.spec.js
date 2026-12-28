import { test, expect } from '@playwright/test'

/**
 * A guest opens `eva-i-pavle.ivyevents.mk`: the invitation opens and the
 * address stays as it was typed, also after a reload and with a guest's own
 * link. The hostname is served from the test's dev server.
 */

const EVENT = '44444444-4444-4444-4444-444444444444'
const SITE = 'http://eva-i-pavle.ivyevents.mk'

async function guestAt(page, baseURL) {
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route(/.*/, async (route) => {
    const url = new URL(route.request().url())
    if (url.hostname === 'eva-i-pavle.ivyevents.mk' && !url.pathname.startsWith('/v1/')) {
      // A file still on its way when the test goes to the next address is nobody's.
      const response = await route.fetch({ url: baseURL + url.pathname + url.search, headers: { ...route.request().headers(), host: new URL(baseURL).host } }).catch(() => null)
      return response ? route.fulfill({ response }).catch(() => {}) : route.abort().catch(() => {})
    }
    const json = (data, status = 200) => route.fulfill({
      status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(data),
    })
    if (url.pathname.endsWith('/public/site')) {
      return json({ success: true, data: { kind: 'EVENT', id: EVENT, label: 'eva-i-pavle', live: true } })
    }
    if (url.pathname.includes('/public/invitation-page/')) {
      return json({ event: { id: EVENT, coupleNames: 'Ева & Павле', date: '2027-06-19', invitationUrl: `https://ivyevents.mk/mk/invitations/coastal-breeze?eventId=${EVENT}` } })
    }
    if (url.pathname.includes('/v1/api/')) return json({ success: true, data: null })
    return route.abort()
  })
}

test('the address stays short on opening, on reload and on a guest\'s own link', async ({ page, baseURL }) => {
  const failures = []
  page.on('pageerror', (e) => failures.push(e.message))
  await guestAt(page, baseURL)

  await page.goto(`${SITE}/`)
  await expect(page.locator('html[lang="mk"]')).toHaveCount(1)
  await expect(page.locator('body')).toContainText('јуни 2027', { timeout: 20000 })
  await expect(page).toHaveURL(`${SITE}/`)

  await page.reload()
  await expect(page.locator('body')).toContainText('јуни 2027', { timeout: 20000 })
  await expect(page).toHaveURL(`${SITE}/`)

  await page.goto(`${SITE}/sq?g=abc123`)
  await expect(page.locator('body')).toContainText('qershor 2027', { timeout: 20000 })
  await expect(page).toHaveURL(`${SITE}/sq?g=abc123`)
  await expect(page.locator('html')).toHaveAttribute('lang', 'sq')

  // Another language, from the invitation itself: still the short address.
  await page.getByTestId('invitation-languages').getByText('EN').click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.locator('body')).toContainText('June', { timeout: 20000 })
  await expect(page).toHaveURL(`${SITE}/en?g=abc123`)
  expect(failures).toEqual([])
})
