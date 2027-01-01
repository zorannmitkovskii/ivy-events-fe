import { test, expect } from '@playwright/test'

/** An agency's site on its own domain: only that site, and nothing before the domain is proven (AG-115). */
const SITE = {
  slug: 'bela', name: 'Бела', model: 'CLASSIC', city: 'Скопје', imageUrls: {}, tags: [], projects: [], testimonials: [],
  content: { hero: { title: 'Настани со', titleAccent: 'јасен план.' }, contact: { title: 'Кажете ни.' } },
}

async function onOwnDomain(page, baseURL, proven) {
  const asked = []
  await page.route('https://agencija.mk/**', async (route) => {
    const url = new URL(route.request().url())
    return route.fulfill({ response: await route.fetch({ url: baseURL + url.pathname + url.search }) })
  })
  await page.route('**/v1/api/**', (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname.replace('/v1/api', '')
    asked.push(url.origin + path)
    if (path === '/public/site') {
      return proven ? route.fulfill({ json: { success: true, data: { kind: 'AGENCY', label: 'bela', live: true } } }) : route.fulfill({ status: 404, json: {} })
    }
    return route.fulfill({ json: { success: true, data: path === '/public/agencies/bela' ? SITE : null } })
  })
  return asked
}

test('a proven domain shows the agency and no other page', async ({ page, baseURL }) => {
  const asked = await onOwnDomain(page, baseURL, true)
  await page.goto('https://agencija.mk/')
  await expect(page.locator('.agency-site')).toContainText('Настани со')
  expect(asked).toContain('https://api.ivyevents.mk/public/agencies/bela')
  await page.goto('https://agencija.mk/mk/a/druga')
  await expect(page).toHaveURL(/agencija\.mk\/mk\/a\/bela$/)
})

test('a domain nobody has proven shows no agency, whatever the path', async ({ page, baseURL }) => {
  const asked = await onOwnDomain(page, baseURL, false)
  await page.goto('https://agencija.mk/mk/a/bela')
  await expect(page.getByTestId('not-found')).toBeVisible()
  expect(asked.filter((one) => one.includes('/public/agencies/'))).toEqual([])
})
