/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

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

for (const width of [360, 1280]) {
  test(`the owner sees the steps (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
    await page.route('**/v1/api/**', (route) => {
      const path = new URL(route.request().url()).pathname.replace('/v1/api', '')
      const data = path === '/me/privileges' ? [{ type: 'AGENCY', owner: true, privileges: ['agency:dashboard'] }]
        : path === '/crm/agency/site/domain' ? { allowed: true, domain: 'agencija.mk', status: 'PENDING_VERIFICATION', recordName: '_ivy-verify.agencija.mk', recordValue: '5f0c3a9d2b7e4816a1c4d9e0f7b36528', problem: 'TXT записот сè уште не е видлив. DNS промените понекогаш траат до 24 часа.', checkedAt: '2026-12-31T10:00:00Z' }
          : path === '/crm/agency/site/versions' ? []
            : path === '/crm/agency/site' ? { ...SITE, saved: true, published: true, version: 1, changed: false, host: 'bela.ivyevents.mk' } : null
      return route.fulfill({ json: { success: true, data } })
    })
    await signIn(page, { userId: '11111111-1111-1111-1111-111111111111', eventId: 'none', lang: 'mk', roles: ['AGENCY'] })
    await page.goto('/mk/agency/site')
    await page.locator('.se-tabs button').last().click()
    await expect(page.getByTestId('domain-problem')).toContainText('TXT')
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    if (process.env.SHOTS) await page.getByTestId('site-domain').screenshot({ path: `${process.env.SHOTS}/domain-${width}.png` })
  })
}
