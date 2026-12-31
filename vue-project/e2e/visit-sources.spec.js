import { test, expect } from '@playwright/test'

/**
 * AD-20: what one browser really sends for a direct visit, a tagged link, a
 * walk between our pages and a second visit. The API is stubbed and listens.
 */

const HOME = '/mk'

async function listen(context) {
  const sent = []
  await context.addInitScript(() => {
    localStorage.setItem('cookie_consent', 'accepted')
    localStorage.setItem('cookie_consent_version', '2')
  })
  await context.route(/googletagmanager|google-analytics/, (route) => route.abort())
  await context.route('**/v1/api/**', (route) => {
    if (route.request().url().includes('/public/site-events')) sent.push(JSON.parse(route.request().postData()))
    return route.fulfill({ json: [] })
  })
  return sent
}

/** Closes the visit, so everything still queued is sent. */
async function leave(page, sent) {
  const before = sent.length
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')))
  await expect.poll(() => sent.length).toBeGreaterThan(before)
}
const views = (batches) => batches.flatMap((batch) => batch.events).filter((event) => event.type === 'PAGE_VIEW')

test('a direct visit has no source and no previous page', async ({ context, page }) => {
  const sent = await listen(context)
  await page.goto(HOME)
  await page.waitForLoadState('networkidle')
  await leave(page, sent)

  expect(new Set(sent.map((batch) => batch.source))).toEqual(new Set([null]))
  expect(views(sent).map((view) => view.referrer).filter(Boolean)).toEqual([])
  expect(views(sent)).toHaveLength(1)
})

test('a tagged link keeps its source between pages, after a refresh and on the next visit', async ({ context, page }) => {
  const sent = await listen(context)
  await page.goto(`${HOME}?utm_source=instagram&utm_medium=bio`, { referer: 'https://l.instagram.com/' })
  await page.locator('a[href="/mk/faq"]').first().evaluate((link) => link.click())
  await expect(page).toHaveURL(/\/mk\/faq$/)
  await leave(page, sent)
  await page.reload()
  await page.waitForLoadState('networkidle')
  await leave(page, sent)
  const firstVisit = new Set(sent.map((batch) => batch.sessionId))
  expect(firstVisit.size).toBe(1)
  expect(new Set(sent.map((batch) => batch.source))).toEqual(new Set(['instagram / bio']))
  expect(views(sent).map((view) => view.path)).toEqual([HOME, '/mk/faq', '/mk/faq'])
  // Only the page that was opened first names the page before it; a click inside the site does not.
  expect(views(sent).map((view) => view.referrer)[0]).toContain('instagram.com')
  expect(views(sent)[1].referrer).toBeNull()

  sent.length = 0
  const again = await context.newPage()
  await again.goto(HOME)
  await again.waitForLoadState('networkidle')
  await leave(again, sent)
  expect(firstVisit.has(sent[0].sessionId)).toBe(false)
  expect(sent[0].source).toBe('instagram / bio')
})
