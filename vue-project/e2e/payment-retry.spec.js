import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** US-07: a payment that did not go through is tried again with the same things; one that did is never offered again. */
const EVENT = '99999999-9999-9999-9999-999999999999'
const GB = 1024 ** 3
const pkg = (packageCategory, packageType, price, gallery = null) => ({ id: packageCategory + packageType, packageCategory, packageType, name: packageType, price, currentPrice: price, currency: 'MKD', gallery, features: [] })
const room = (gb) => ({ storageBytes: gb * GB, uploadDays: 30, accessMonths: 12 })
const LISTS = {
  WEDDING: [pkg('WEDDING', 'INV_BASIC', 2999), pkg('WEDDING', 'INV_PRO', 4999), pkg('WEDDING', 'INV_PREMIUM', 8999, room(5))],
  GALLERY: [pkg('GALLERY', 'GALLERY_BASIC', 2000, room(3)), pkg('GALLERY', 'GALLERY_PREMIUM', 3000, room(5))],
}

async function setUp(page, categoryType) {
  const state = { bank: 'FAILED', inits: [], held: [] }
  const json = (body) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route('**/v1/api/**', (route) => {
    const path = new URL(route.request().url()).pathname
    const active = state.held.length > 0
    if (path.endsWith(`/events/${EVENT}`)) return route.fulfill(json({ id: EVENT, name: 'Ана', categoryType, status: active ? 'ACTIVE' : 'DRAFT', date: '2099-06-12', invitation: categoryType === 'WEDDING' ? { invitationName: 'coastal-breeze' } : null }))
    if (path.endsWith('/events')) return route.fulfill(json([{ id: EVENT, categoryType, status: active ? 'ACTIVE' : 'DRAFT' }]))
    if (path.endsWith('/add-ons')) {
      const hasGallery = state.held.some((type) => type.startsWith('GALLERY_') || type === 'INV_PREMIUM')
      return route.fulfill(json({ success: true, data: { packages: state.held, hasGallery, onSale: [], owned: [], upgradeCredits: {}, notSold: hasGallery ? ['GALLERY_BASIC', 'GALLERY_PREMIUM'] : [] } }))
    }
    if (path.endsWith('/publication')) {
      if (state.bank === 'SUCCESS') state.held = state.inits.at(-1).packageTypes
      return route.fulfill(json({ paymentStatus: state.bank, eventId: EVENT, eventStatus: state.bank === 'SUCCESS' ? 'ACTIVE' : 'DRAFT', published: state.bank === 'SUCCESS', publicUrl: null, design: 'coastal-breeze' }))
    }
    return route.fulfill(json({ success: true, data: null }))
  })
  await page.route('**/public/packages/category/**', (route) => route.fulfill(json(LISTS[route.request().url().split('/').pop().split('?')[0].toUpperCase()] || [])))
  await page.route('**/api/payments/*/status', (route) => route.fulfill(json(state.bank)))
  await page.route('**/api/cpay/init', (route) => {
    state.inits.push(route.request().postDataJSON())
    return route.fulfill(json({ paymentUrl: 'https://cpay.test/pay', fields: { Details2: `ref${state.inits.length}` } }))
  })
  await page.route('https://cpay.test/**', (route) => {
    const origin = new URL(route.request().headers().referer).origin
    return route.fulfill({ status: 200, contentType: 'text/html', body: `<meta http-equiv="refresh" content="0;url=${origin}/mk/payment/result?ref=ref${state.inits.length}">` })
  })
  await signIn(page, { userId: '77777777-7777-7777-7777-777777777777', eventId: EVENT, roles: ['USER'] })
  await page.goto('/mk/dashboard/events/packages')
  return state
}

const add = (page, nth) => page.locator('.add-cart-btn').nth(nth).click()

for (const [name, category, choose, types, amount] of [
  ['an invitation', 'WEDDING', (page) => add(page, 1), ['INV_PRO'], 4999],
  ['an invitation and a gallery beside it', 'WEDDING', async (page) => { await add(page, 1); await page.locator('.tab-btn').nth(1).click(); await add(page, 0) }, ['INV_PRO', 'GALLERY_BASIC'], 6999],
  ['an invitation with its gallery included', 'WEDDING', (page) => add(page, 2), ['INV_PREMIUM'], 8999],
  ['a gallery of its own', 'GALLERY', (page) => add(page, 1), ['GALLERY_PREMIUM'], 3000],
]) {
  test(`${name}: failed, tried again the same, bought once`, async ({ page }) => {
    const state = await setUp(page, category)
    await choose(page)
    await page.locator('.cart-checkout-btn').click()
    await expect(page.getByTestId('retry-payment')).toBeVisible()
    await expect(page.getByTestId('publish-success')).toHaveCount(0)
    expect(state.held).toEqual([])

    await page.getByTestId('retry-payment').click()
    await expect(page.locator('.cart-item')).toHaveCount(types.length)
    await expect(page.locator('.cart-total-amount')).toHaveText(`${amount} MKD`)
    state.bank = 'SUCCESS'
    await page.locator('.cart-checkout-btn').click()
    await expect(page.getByTestId('payment-result-title')).not.toContainText('потврдува')
    expect(state.inits).toHaveLength(2)
    expect(state.inits[1]).toMatchObject({ eventId: EVENT, amount })
    expect(state.inits[1].packageTypes.toSorted()).toEqual(types.toSorted())
    expect(state.inits[1].packageTypes).toEqual(state.inits[0].packageTypes)

    // Reload and Back never pay again, and what was bought is not offered.
    await page.reload()
    await expect(page.getByTestId('retry-payment')).toHaveCount(0)
    await page.goto('/mk/dashboard/events/packages')
    await expect(page.locator('.dash-page-title')).toBeVisible()
    await page.waitForLoadState('networkidle')
    await expect(page.locator('.cart-item')).toHaveCount(0)
    if (types.some((type) => type.startsWith('GALLERY_') || type === 'INV_PREMIUM')) {
      await expect(page.locator('main')).not.toContainText('GALLERY_')
    }
    expect(state.inits).toHaveLength(2)
  })
}
