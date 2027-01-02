import { test, expect } from '@playwright/test'
import { pushInApp } from './support/app.js'
import { PACKAGES as OFFERS } from './support/packages.js'

/** Loading, none and failed are three different things, and the last choice is the one shown (ST-02). */
const DESIGNS = [
  { id: 'd1', name: 'Garden Gate', path: 'invitations/garden-gate', eventCategory: 'WEDDING' },
  { id: 'd2', name: 'prom-peonies', path: 'invitations/prom-peonies', eventCategory: 'PROM' },
]
const wait = (ms) => new Promise((done) => setTimeout(done, ms))

/** `answer(path, url)` gives `{ after, status, json }`; what it does not know is an empty success. */
async function server(page, answer) {
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route(/\/(public|v1\/api)\//, async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith('env.js') || url.pathname.startsWith('/src/')) return route.continue()
    const { after = 0, status = 200, json = { success: true, data: [] } } = answer(url.pathname, url) || {}
    await wait(after)
    return route.fulfill({ status, json }).catch(() => {}) // the page may have left
  })
}
const NO_ZERO = /(^|[^\d.,])0\s*(ден|MKD)/

test('the catalogue: slow, none, failed, and again with the same occasion', async ({ page }) => {
  let now = { after: 1500, json: DESIGNS }
  await server(page, (path) => (path.includes('invitation-templates') ? now : null))
  await page.goto('/mk/designs/wedding')
  await expect(page.locator('.list [role="status"].loading')).toBeVisible()
  await expect(page.getByTestId('no-designs')).toHaveCount(0)
  await expect(page.locator('.design')).toHaveCount(1)

  now = { json: [] }
  await page.reload()
  await expect(page.getByTestId('designs-none')).toBeVisible()
  await expect(page.getByTestId('designs-error')).toHaveCount(0)

  now = { status: 503, json: { success: false, status: 503 } }
  await page.reload()
  const failed = page.getByTestId('designs-error')
  await expect(failed).toBeVisible()
  await expect(page.getByTestId('designs-none')).toHaveCount(0)
  now = { json: DESIGNS }
  await failed.getByRole('button').click()
  await expect(page.locator('.design')).toHaveCount(1)
  await expect(page.locator('.list [aria-current="page"]')).toHaveText('Свадби')
  await expect(page).toHaveURL(/\/designs\/wedding$/)
})

test('another occasion chosen before the catalogue came is the one shown', async ({ page }) => {
  await server(page, (path) => (path.includes('invitation-templates') ? { after: 2500, json: DESIGNS } : null))
  await page.goto('/mk/designs/wedding')
  await expect(page.locator('.list [role="status"].loading')).toBeVisible()
  await pushInApp(page, '/mk/designs/prom')
  await expect(page.locator('.design')).toHaveCount(1)
  await expect(page.locator('.design h3')).not.toContainText('Garden')
  await expect(page.locator('.list [aria-current="page"]')).toHaveText('Матура')
})

test('the prices: a break is no price at all, and trying again keeps the occasion', async ({ page }) => {
  let down = true
  await server(page, (path) => {
    const category = path.match(/\/packages\/category\/(\w+)/)?.[1]
    if (!category) return null
    return down ? { status: 503, json: { success: false, status: 503 } } : { json: OFFERS[category] ?? [] }
  })
  await page.goto('/mk/packages?category=prom')
  const failed = page.locator('.packages-error')
  await expect(failed).toBeVisible()
  await expect(page.getByTestId('plan')).toHaveCount(0)
  expect(await page.locator('#app').innerText()).not.toMatch(NO_ZERO)
  down = false
  await failed.getByRole('button').click()
  await expect(page.getByTestId('plan')).toHaveCount(OFFERS.PROM.length)
  await expect(page).toHaveURL(/category=prom/)
  await expect(page.locator('.plans')).toContainText(new Intl.NumberFormat('de-DE').format(OFFERS.PROM[0].currentPrice ?? OFFERS.PROM[0].price))
})

test('a package that came without a price is not shown for nothing', async ({ page }) => {
  await server(page, (path) => (path.includes('/packages/category/PROM')
    ? { json: OFFERS.PROM.map((pkg, i) => (i ? pkg : { ...pkg, price: null, currentPrice: null })) } : null))
  await page.goto('/mk/packages?category=prom')
  await expect(page.getByTestId('plan')).toHaveCount(OFFERS.PROM.length - 1)
  expect(await page.locator('.plans').innerText()).not.toMatch(NO_ZERO)
})

test('three quick occasions: the slow answers of the first two change nothing', async ({ page }) => {
  const after = { WEDDING: 1800, BIRTHDAY: 1200, PROM: 100 }
  await server(page, (path) => {
    const category = path.match(/\/packages\/category\/(\w+)/)?.[1]
    return category ? { after: after[category] ?? 0, json: OFFERS[category] ?? [] } : null
  })
  await page.goto('/mk/packages?category=wedding')
  for (const slug of ['birthday', 'prom']) {
    await pushInApp(page, `/mk/packages?category=${slug}`)
  }
  await page.waitForTimeout(2500)
  await expect(page.getByTestId('plan')).toHaveCount(OFFERS.PROM.length)
  const first = new Intl.NumberFormat('de-DE').format(OFFERS.PROM[0].currentPrice ?? OFFERS.PROM[0].price)
  await expect(page.getByTestId('plan').first()).toContainText(first)
})

test('the directory: the last filter wins over a slower one, and a break can be tried again', async ({ page }) => {
  let down = false
  const vendor = (city) => ({ id: city, slug: city, name: `Студио ${city}`, type: 'PHOTOGRAPHY', city })
  await server(page, (path, url) => {
    if (path.endsWith('/vendors/cities')) return { json: { success: true, data: ['Скопје', 'Битола', 'Охрид'] } }
    if (!/\/vendors$|\/vendors\/search$/.test(path)) return null
    if (down) return { status: 503, json: { success: false, status: 503 } }
    const city = url.searchParams.get('city') || 'Скопје'
    return { after: { Битола: 1500 }[city] ?? 50, json: { success: true, data: { content: [vendor(city)], totalPages: 1, totalElements: 1 } } }
  })
  await page.goto('/mk/vendors')
  await expect(page.getByTestId('directory-results')).toContainText('Студио Скопје')
  const go = (city) => pushInApp(page, `/mk/vendors?city=${encodeURIComponent(city)}`)
  await go('Битола')
  await go('Охрид')
  await page.waitForTimeout(2200)
  await expect(page.getByTestId('directory-results')).toContainText('Студио Охрид')
  await expect(page.getByTestId('directory-results')).not.toContainText('Битола')

  down = true
  await page.reload()
  const failed = page.getByTestId('directory-error')
  await expect(failed).toBeVisible()
  await expect(page.getByTestId('directory-empty')).toHaveCount(0)
  down = false
  await failed.getByRole('button').click()
  await expect(page.getByTestId('directory-results')).toContainText('Студио Охрид')
  await expect(page).toHaveURL(/city=/)
})
