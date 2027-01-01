import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'
import { PACKAGES, stubPackages } from './support/packages.js'

/** The package picked on the price list is the one paid for: same product, same sum (UX-01, PRICE-01, QA-01). */
const USER_ID = '11111111-1111-1111-1111-111111111111'
const EVENT_ID = '22222222-2222-2222-2222-222222222222'
const REF = 'IVY-TEST-1'

/** The rest of the server: one event of the occasion, a payment that is confirmed at once, and what was counted. */
async function server(page, category, { events = [EVENT_ID], consent = false } = {}) {
  const seen = { paid: null, created: [], steps: [] }
  if (consent) await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'accepted'); localStorage.setItem('cookie_consent_version', '2') })
  await stubPackages(page)
  const ok = (route, data) => route.fulfill({ json: { success: true, data } })
  const event = { id: EVENT_ID, categoryType: category, eventCategory: category, name: 'Тест', status: 'DRAFT', date: '2027-09-10' }
  await page.route(/\/v1\/api\/events(\/full)?(\?.*)?$/, (route) => {
    if (route.request().method() !== 'POST') return ok(route, events.map((id) => ({ ...event, id })))
    seen.created.push(route.request().postDataJSON())
    events.push(EVENT_ID)
    return route.fulfill({ json: event })
  })
  await page.route(new RegExp(`/v1/api/events?/(full/)?${EVENT_ID}(/full)?$`), (route) => route.fulfill({ json: event }))
  await page.route(/\/add-ons$/, (route) => ok(route, { packages: [], hasGallery: false, hasPlanning: true, onSale: [], owned: [], upgradeCredits: {}, notSold: [] }))
  await page.route(/\/site-events$/, (route) => { seen.steps.push(...route.request().postDataJSON().events.filter(({ type }) => type === 'STEP')); return ok(route, null) })
  await page.route(/\/cpay\/|\/payments\/cpay/, (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    seen.paid = route.request().postDataJSON()
    return ok(route, { paymentUrl: '/mk/contact', fields: { Details2: REF } })
  })
  return seen
}

const pick = async (page, lang, category, type) => {
  await page.goto(`/${lang}/packages?category=${category.toLowerCase()}`)
  const at = PACKAGES[category].findIndex(({ packageType }) => packageType === type)
  await page.getByTestId('plan').nth(at).locator('a.btn').click()
}

for (const [category, type, name, sum] of [
  ['BIRTHDAY', 'INV_PREMIUM', 'Спомени', 3490], ['CORPORATE', 'INV_PRO', 'Настан', 1490], ['WEDDING', 'INV_PRO', 'Pro', 4999], ['GALLERY', 'GALLERY_BASIC', 'Basic', 2000],
]) {
  test(`${category} ${name}: chosen on the price list, ${sum} at the checkout`, async ({ page }) => {
    const seen = await server(page, category)
    await signIn(page, { userId: USER_ID, eventId: EVENT_ID, roles: ['USER'] })
    // signIn seeds a wedding on every load; the occasion here is the event's.
    await page.addInitScript((own) => {
      const state = JSON.parse(localStorage.getItem('onboarding_state_v1'))
      const kept = JSON.parse(sessionStorage.getItem('e2e_chosen') || '{}')
      localStorage.setItem('onboarding_state_v1', JSON.stringify({ ...state, selectedCategory: own, ...kept }))
    }, category)
    await pick(page, 'mk', category, type)
    await expect(page).toHaveURL(/dashboard\/events\/packages/)
    await expect(page.locator('.cart-item')).toHaveCount(1)
    await expect(page.locator('.cart-item-name')).toContainText(new RegExp(name, 'i'))
    await expect(page.locator('.cart-total-amount')).toHaveText(`${sum} MKD`)
    await page.locator('.cart-checkout-btn').click()
    await expect.poll(() => seen.paid).toMatchObject({ amount: sum, packageTypes: [type], eventId: EVENT_ID })
    expect(seen.created).toEqual([])
  })
}

test('before an account the choice is in sight, can be changed, and Back brings it again', async ({ page }) => {
  await server(page, 'BIRTHDAY')
  await pick(page, 'mk', 'BIRTHDAY', 'INV_PREMIUM')
  await expect(page.getByTestId('chosen-plan')).toContainText('Спомени')
  await expect(page.getByTestId('chosen-plan')).toContainText('3.490')
  await page.goBack()
  await expect(page.locator('[data-category=BIRTHDAY]')).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('plan').nth(1).locator('a.btn').click()
  await expect(page.getByTestId('chosen-plan')).toContainText('Прослава')
  await expect(page.getByTestId('chosen-plan')).toContainText('1.490')
})

test('a new account that chose a gallery makes one gallery and no invitation', async ({ page }) => {
  const seen = await server(page, 'GALLERY', { events: [], consent: true })
  await signIn(page, { userId: USER_ID, eventId: '', roles: ['USER'] })
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return
    sessionStorage.setItem('seeded', '1')
    localStorage.setItem('onboarding_state_v1', JSON.stringify({ selectedPackageType: 'GALLERY_BASIC', selectedPackageCategory: 'GALLERY', packagePickedLast: true }))
  })
  await page.goto('/mk/event-category')
  await page.locator('.action-btn').click()
  await expect.poll(() => seen.created.length).toBe(1)
  expect(seen.created[0]).toMatchObject({ categoryType: 'GALLERY' })
  await expect(page.locator('.cart-total-amount')).toHaveText('2000 MKD')
  await expect(page.getByTestId('top-edit-invitation')).toHaveCount(0)
  await page.locator('.cart-checkout-btn').click()
  await expect.poll(() => seen.steps.map(({ label, occasion, packageType }) => `${label} ${occasion} ${packageType}`))
    .toEqual(['gallery_saved GALLERY GALLERY_BASIC', 'summary_opened GALLERY GALLERY_BASIC', 'checkout_started GALLERY GALLERY_BASIC'])
  expect(seen.created).toHaveLength(1)
})
