import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { signIn } from './support/session.js'

/** TD-13: featured vendors in a real browser, on a computer and on a phone. The API is stubbed. */

const USER_ID = '33333333-3333-3333-3333-333333333333'
const texts = (lang) => JSON.parse(readFileSync(new URL(`../src/i18n/locales/${lang}.json`, import.meta.url), 'utf8'))
const soon = (hours) => new Date(Date.now() + hours * 3600 * 1000 + 60000).toISOString()

const vendor = (n) => ({ id: `v-${n}`, name: `Фото студио со подолго име ${n}`, slug: `studio-${n}`, type: 'PHOTOGRAPHY',
  city: 'Скопје', description: 'Свадби, матури и родендени низ цела Македонија.', founder: n === 1 })
const PRICES = [['MONTH', 1040, 1490], ['YEAR', 10430, 14900]].map(([period, price, basePrice]) => ({
  period, price, basePrice, discountPct: 30, currency: 'MKD', kind: 'TERM', until: '2027-03-10T11:00:00Z' }))
const VIEW = { onSale: true, salesFrom: '2027-01-31T23:00:00Z', type: 'PHOTOGRAPHY', city: 'Скопје', places: 3, free: 1,
  place: null, waiting: null, canBuy: true, canJoin: false, prices: PRICES }
const FULL = { ...VIEW, free: 0, canBuy: false, canJoin: true }
const PLAN = { vendorId: 'v-1', plan: 'BASIC', status: 'FREE_PERIOD', paidUntil: '2027-04-30T22:00:00Z', founder: true,
  prices: [{ plan: 'BASIC', period: 'YEAR', price: 3430, basePrice: 4900, discountPct: 30, currency: 'MKD' }],
  history: [], documents: [], invoicesAreReal: false,
  // Paying by transfer is offered once Ivy has an account (VD-74).
  bank: { payee: 'IvyEvents', bankName: 'Банка', account: '300000000000000' },
  billing: { companyName: 'Студио ДООЕЛ', taxId: '4030001234567', address: 'Улица 1', city: 'Скопје', vatPayer: true } }
const GROUP = { type: 'PHOTOGRAPHY', cityKey: 'skopje', city: 'Скопје', free: 1,
  places: [{ place: 1, vendorId: 'v-1', name: vendor(1).name, status: 'ACTIVE', endsAt: '2027-03-10T11:00:00Z', source: 'CARD' },
    { place: 2, vendorId: 'v-2', name: vendor(2).name, status: 'HELD', holdReason: 'BANK', holdUntil: '2027-02-12T11:00:00Z' }],
  waiting: [{ id: 'w-1', vendorId: 'v-3', name: vendor(3).name, founder: true, paid: false, joinedAt: '2027-02-10T11:00:00Z' }] }

async function stub(page, answers) {
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route('**/v1/api/**', async (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname.replace('/v1/api', '')
    const answer = answers[`${route.request().method()} ${path}`]
    const data = typeof answer === 'function' ? answer(url.searchParams) : answer
    // /me answers bare.
    const body = path === '/vendor-portal/me' ? data : { success: true, data: data ?? null }
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) })
  })
}

/** Nothing sticks out sideways. */
const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

for (const [name, viewport] of [['computer', { width: 1280, height: 900 }], ['phone', { width: 375, height: 812 }]]) {
  for (const lang of ['mk', 'sq', 'en']) {
    test(`${name}, ${lang}: featured on top of the directory`, async ({ page }) => {
      await page.setViewportSize(viewport)
      const t = texts(lang)
      await stub(page, {
        'GET /public/vendors': (q) => ({ totalPages: 2, content: q.get('page') === '1' ? [vendor(5)] : [1, 2, 3, 4].map(vendor) }),
        'GET /public/vendors/featured': [vendor(2), vendor(3)],
        'GET /public/vendors/cities': ['Скопје'],
      })
      await page.goto(`/${lang}/vendors?type=PHOTOGRAPHY&city=${encodeURIComponent('Скопје')}`)
      const row = page.getByTestId('featured-row')
      await expect(row.getByRole('heading', { level: 2 })).toHaveText(t.directory.featured)
      await expect(row.getByRole('listitem')).toHaveCount(2)
      await expect(page.getByTestId('directory-results').getByRole('listitem')).toHaveCount(2)

      const badge = row.getByTestId('featured-badge').first()
      await badge.focus()
      await expect(row.getByRole('tooltip').first()).toHaveText(t.directory.featuredPaid)
      expect(await wide(page)).toBeLessThanOrEqual(0)

      await page.getByRole('button', { name: t.directory.next }).click()
      await expect(page.getByTestId('directory-results')).toContainText('5')
      await expect(row).toHaveCount(0)
    })

    test(`${name}, ${lang}: full, on the list, then an offer`, async ({ page }) => {
      await page.setViewportSize(viewport)
      const t = texts(lang).vendorPlan.featured
      let view = FULL
      const paid = []
      page.on('request', (r) => { if (r.url().endsWith('/plan/checkout')) paid.push(r.postDataJSON()) })
      await stub(page, {
        'GET /vendor-portal/me': { vendorId: 'v-1', slug: 'studio-1', name: 'Студио', type: 'PHOTOGRAPHY', capabilities: [], approvalStatus: 'APPROVED' },
        'GET /me/privileges': [{ type: 'VENDOR', owner: true, privileges: ['vendor:overview', 'vendor:settings', 'vendor:profile'] }],
        'GET /vendor-portal/plan': PLAN,
        'GET /vendor-portal/plan/featured': () => view,
        'POST /vendor-portal/plan/featured/waitlist': () => (view = { ...FULL, canJoin: false, waiting: { position: 2, paid: false } }),
        'POST /vendor-portal/plan/checkout': { method: 'BANK', amount: 1040, reference: 'abc123def', bank: { payee: 'IvyEvents', bankName: 'Банка', account: '300000000000000' } },
      })
      await signIn(page, { userId: USER_ID, lang, roles: ['VENDOR'] })
      await page.goto(`/${lang}/vendor/plan`)
      const card = page.getByTestId('featured-card')
      await expect(card.getByTestId('featured-state')).toHaveText(t.state.FULL)
      await card.getByTestId('featured-join').click()
      await expect(card.getByTestId('featured-state')).toHaveText(t.state.WAITING.replace('{n}', '2'))

      view = { ...VIEW, free: 0, place: { status: 'HELD', holdReason: 'OFFER', holdUntil: soon(47), city: 'Скопје', inOldGroup: false } }
      await page.reload()
      await expect(card.getByTestId('featured-state')).toContainText(t.hoursLeft.replace('{n}', '47'))
      expect(await wide(page)).toBeLessThanOrEqual(0)
      await card.getByTestId('featured-bank-pay').click()
      await expect(card.getByTestId('bank-result')).toContainText('abc123def')
      expect(paid.at(-1)).toMatchObject({ plan: 'FEATURED', period: 'MONTH', method: 'BANK', amount: 1040 })
    })

    test(`${name}, ${lang}: the admin's places`, async ({ page }) => {
      await page.setViewportSize(viewport)
      const t = texts(lang).vendorPlan.admin
      await stub(page, {
        'GET /admin/vendor-plans': [1, 2, 3].map((n) => ({ vendorId: `v-${n}`, name: vendor(n).name, city: 'Скопје', approvalStatus: 'APPROVED', status: 'ACTIVE' })),
        'GET /admin/vendor-featured': [GROUP],
      })
      await signIn(page, { userId: USER_ID, lang, roles: ['ADMIN'] })
      await page.goto(`/${lang}/admin/vendor-plans`)
      await page.getByTestId('plans-tab-featured').click()
      const group = page.getByTestId('featured-group-PHOTOGRAPHY-skopje')
      await expect(group).toContainText(/10[./]03[./]2027/)
      await expect(group).toContainText(t.featured.waiting)
      await expect(group.getByRole('button', { name: t.featured.release })).toHaveCount(2)
      expect(await group.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
    })
  }
}

/** R30-15: with nobody in it the directory is the way in for vendors, and is kept out of search results. */
for (const [name, viewport] of [['computer', { width: 1280, height: 900 }], ['phone', { width: 375, height: 812 }]]) {
  for (const lang of ['mk', 'sq', 'en']) {
    test(`${name}, ${lang}: an empty directory says how to open a profile`, async ({ page }) => {
      await page.setViewportSize(viewport)
      const t = texts(lang).directory
      await stub(page, { 'GET /public/vendors': { totalPages: 0, content: [] }, 'GET /public/vendors/featured': [], 'GET /public/vendors/cities': [] })
      await page.goto(`/${lang}/vendors`)
      await expect(page.locator('h1')).toHaveText(t.vendorsHeading)
      await expect(page.getByTestId('directory-empty').getByRole('listitem')).toHaveText([t.step1, t.step2, t.step3])
      await expect(page.getByTestId('directory-empty').getByRole('link')).toHaveAttribute('href', `/${lang}/become-vendor`)
      await expect(page.getByTestId('directory-filters')).toHaveCount(0)
      await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', 'noindex, follow')
      await expect(page.locator('meta[name=description]')).toHaveAttribute('content', t.vendorsLead)
      expect(await wide(page)).toBeLessThanOrEqual(0)
      // The next public page starts over (NEW-02).
      await page.locator(`footer a[href="/${lang}/faq"]`).first().click()
      await expect(page).toHaveURL(new RegExp(`/${lang}/faq`))
      await expect(page.locator('meta[name=robots]')).toHaveCount(0)
    })
  }
}
