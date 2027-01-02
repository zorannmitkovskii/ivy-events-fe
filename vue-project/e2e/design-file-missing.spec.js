/* global process */
import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'

/**
 * A design's files do not come (ST-01): one reload, then a message with a way
 * on; never a blank page, a loop or a lost draft. The patterns name the files
 * of the dev server and of a build alike.
 */
const PAGE = /UnifiedWeddingInvitation[^/]*\.(vue|js)(\?|$)/
const DESIGN = /garden-gate[^/]*\.(html\?|js$)/
const LIST = /InvitationDesignsPage[^/]*\.(vue|js)(\?|$)/
const template = { id: 'garden-gate', name: 'Garden Gate', path: 'invitations/garden-gate', eventCategory: 'WEDDING' }
const DRAFT = { version: 1, mine: 'Ева и Павле' }

test.beforeEach(async ({ page }) => {
  await page.addInitScript((draft) => {
    localStorage.setItem('cookie_consent', 'rejected')
    localStorage.setItem('e2e-kept', JSON.stringify(draft))
  }, DRAFT)
  await page.route(/\/(public|v1\/api)\//, (route) => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('env.js') || path.startsWith('/src/')) return route.continue()
    return route.fulfill({ json: path.includes('invitation-templates') ? [template] : { success: true, data: [] } })
  })
})

/** Answers 503 to a file `times` times; `asked` counts every ask. */
async function breakFile(page, file, times) {
  const state = { asked: 0, left: times }
  await page.route(file, (route) => {
    state.asked++
    return state.left-- > 0 ? route.fulfill({ status: 503, body: 'busy' }) : route.continue()
  })
  return state
}
const countLoads = (page) => { const seen = { n: 0 }; page.on('request', (r) => { if (r.isNavigationRequest() && r.frame() === page.mainFrame()) seen.n++ }); return seen }
const example = (page) => page.getByTestId('animated-invitation').locator('iframe').first()
const kept = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('e2e-kept')))

test('one failed file: the same example opens by itself', async ({ page }) => {
  await breakFile(page, PAGE, 1)
  await page.goto('/mk/designs/wedding')
  await page.locator('.design a').first().click()
  await expect(example(page)).toBeVisible({ timeout: 15000 })
  await expect(page).toHaveURL(/\/mk\/invitations\/garden-gate/)
  expect(await kept(page)).toEqual(DRAFT)
})

for (const [lang, again, back] of [['mk', 'Обиди се повторно', 'Назад кон дизајните'], ['sq', 'Provo përsëri', 'Kthehu te dizajnet']]) {
  test(`${lang}: the page's file keeps failing, from the list and on a new visit`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 })
    const broken = await breakFile(page, PAGE, 99)
    await page.goto(`/${lang}/designs/wedding`)
    const loads = countLoads(page)
    await page.locator('.design a').first().click()
    const notice = page.getByTestId('load-failed')
    await expect(notice).toBeVisible({ timeout: 15000 })
    await page.waitForTimeout(2500)
    expect(loads.n).toBeLessThanOrEqual(2)
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/design-missing-${lang}.png` })

    // Another visit while it is still down: said at once, without a loop.
    await page.goto(`/${lang}/invitations/garden-gate`)
    await expect(notice).toBeVisible({ timeout: 15000 })

    broken.left = 0
    await notice.getByRole('button', { name: again }).click()
    await expect(example(page)).toBeVisible({ timeout: 15000 })
    await expect(page).toHaveURL(new RegExp(`/${lang}/invitations/garden-gate`))
    await expect(notice).toHaveCount(0)
    expect(await kept(page)).toEqual(DRAFT)

    broken.left = 99
    await page.reload()
    await notice.getByRole('link', { name: back }).click()
    await expect(page.locator('.design').first()).toBeVisible()
    await expect(page).toHaveURL(new RegExp(`/${lang}/designs$`))
  })
}

test('only the drawing fails: the same two ways on', async ({ page }) => {
  const broken = await breakFile(page, DESIGN, 99)
  await page.goto('/mk/invitations/garden-gate')
  const notice = page.locator('[role="alert"]', { hasText: 'Обиди се повторно' })
  await expect(notice).toBeVisible({ timeout: 15000 })
  await expect(notice.getByRole('link', { name: 'Назад кон дизајните' })).toBeVisible()
  broken.left = 0
  await notice.getByRole('button').click()
  await expect(example(page)).toBeVisible({ timeout: 15000 })
  await expect(notice).toHaveCount(0)
})

test('a tab from before a new version goes where it was going', async ({ page }) => {
  await page.goto('/mk/packages')
  await expect(page.locator('h1').first()).toBeVisible()
  // The old name is gone until the page is loaded anew, as after a deploy.
  let fresh = false
  page.on('request', (r) => { if (r.isNavigationRequest()) fresh = true })
  await page.route(LIST, (route) => (fresh ? route.continue() : route.fulfill({ status: 404, body: '' })))
  await page.locator('a[href^="/mk/designs"]:visible').first().click()
  await expect(page.locator('.design').first()).toBeVisible({ timeout: 15000 })
  await expect(page).toHaveURL(/\/mk\/designs/)
  expect(fresh).toBe(true)
})

test('the app\'s first file does not come: a message, and one tap opens it', async ({ page }) => {
  const broken = await breakFile(page, /\/(src\/main\.js|assets\/index-[^/]+\.js)(\?|$)/, 99)
  const loads = countLoads(page)
  await page.goto('/mk/designs')
  const bar = page.locator('#ivy-no-app')
  await expect(bar).toContainText('Страницата не се вчита')
  await page.waitForTimeout(1500)
  expect(loads.n).toBe(2)
  broken.left = 0
  await bar.getByRole('button').click()
  await expect(page.locator('.design').first()).toBeVisible({ timeout: 15000 })
  await expect(bar).toHaveCount(0)
})
