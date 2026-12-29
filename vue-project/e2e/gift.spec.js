import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/**
 * TD-21: an invitation package bought as a gift and used with a code.
 * The API is stubbed; what is proven here is what people see and what the page
 * sends. GIFT_SHOTS=<dir> also writes the screenshots.
 */

const USER = '77777777-7777-7777-7777-777777777777'
const EVENT = '99999999-9999-9999-9999-999999999999'
const TOKEN = 'tok-3f9a1c'
const CODE = 'IVY-K7QM-3XPA-9WDT'
const SIZES = [{ width: 390, height: 844 }, { width: 1280, height: 900 }]

const json = (body, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })
const ok = (data) => json({ success: true, message: 'OK', data })
const fail = (status, errorCode, validationErrors) => json({ success: false, message: errorCode, data: {
  status, errorCode, detail: errorCode, validationErrors,
} }, status)

const PACKAGES = [
  { type: 'INV_BASIC', name: { mk: 'Основен', sq: 'Bazë', en: 'Basic' }, price: 2999, currency: 'MKD' },
  { type: 'INV_PRO', name: { mk: 'Елегант', sq: 'Elegant', en: 'Elegant' }, price: 4999, currency: 'MKD' },
  { type: 'INV_PREMIUM', name: { mk: 'Премиум', sq: 'Premium', en: 'Premium' }, price: 8999, currency: 'MKD' },
]
const OPEN = { enabled: true, salesOpen: true, canBuy: true, validMonths: 18, packages: PACKAGES }

const GIFT = {
  status: 'ACTIVE', code: CODE, packageType: 'INV_PRO', packageName: PACKAGES[1].name, amount: 4999, currency: 'MKD',
  buyerName: 'Тетка Марија', recipientNames: 'Ана и Марко', recipientEmail: '', message: 'Среќен почеток!\nСе гледаме на свадбата.',
  lang: 'mk', sendOn: null, sentAt: null, validUntil: '2028-06-28', editable: true, resendsLeft: 5,
}

async function start(page, { offer = OPEN, size = SIZES[0] } = {}) {
  await page.setViewportSize(size)
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route('**/v1/api/**', (route) => route.fulfill(ok(null)))
  await page.route('**/public/**', (route) => (route.request().resourceType() === 'document' ? route.fallback() : route.fulfill(ok(null))))
  await page.route('**/public/gifts/offer', (route) => route.fulfill(ok(offer)))
}

async function shot(page, name, options = { fullPage: true }) {
  if (process.env.GIFT_SHOTS) await page.screenshot({ path: `${process.env.GIFT_SHOTS}/${name}.png`, ...options })
}

async function noSideScroll(page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
}

/** No raw key like "gift.steps.you" on the page. */
async function noRawKeys(page) {
  expect(await page.locator('body').innerText()).not.toMatch(/\bgift\.[a-z]+/i)
}

const TITLES = { mk: 'Подарете покана за свадба', sq: 'Dhuroni ftesën e dasmës', en: 'Give a wedding invitation' }

for (const lang of ['mk', 'sq', 'en']) {
  for (const size of SIZES) {
    test(`the gift page, its card and the buyer's page in ${lang} at ${size.width} px`, async ({ page }) => {
      await start(page, { size })
      await page.goto(`/${lang}/gift`)
      await expect(page.locator('h1')).toHaveText(TITLES[lang])
      await page.locator('#recipientNames').fill('Ѓорѓи и Çlirime')
      await page.locator('#buyerName').fill('Marija')
      await page.locator('#message').fill('First line\nsecond line')
      await expect(page.getByTestId('card-names')).toHaveText('Ѓорѓи и Çlirime')
      await expect(page.getByTestId('card-message')).toContainText('second line')
      await expect(page.getByTestId('gift-rules').locator('li')).toHaveCount(4)
      await noRawKeys(page)
      await noSideScroll(page)
      await shot(page, `gift-page-${lang}-${size.width}`)

      await page.route(`**/public/gifts/${TOKEN}`, (route) => route.fulfill(ok({ ...GIFT, lang })))
      await page.goto(`/${lang}/gift/${TOKEN}`)
      await expect(page.getByTestId('card-code')).toHaveText(CODE)
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
      await noRawKeys(page)
      await noSideScroll(page)
      await shot(page, `gift-card-${lang}-${size.width}`)
    })
  }
}

test('buying: mistakes are named, the server gets the choice, the bank gets the form, the return shows the card', async ({ page }) => {
  await start(page)
  const sent = []
  await page.route('**/public/gifts/checkout', (route) => {
    sent.push(route.request().postDataJSON())
    return route.fulfill(ok({ reference: 'GIFTREF1', token: TOKEN, redirect: {
      paymentUrl: 'http://bank.test/pay', fields: { Details2: 'GIFTREF1', AmountToPay: '899900' },
    } }))
  })
  let bank = ''
  await page.route('http://bank.test/pay', (route) => {
    bank = route.request().postData()
    return route.fulfill({ status: 200, contentType: 'text/html', body: '<p>bank</p>' })
  })

  await page.goto('/mk/gift')
  await page.locator('input[value="INV_PREMIUM"]').check()
  await expect(page.getByTestId('gift-total')).toHaveText('8.999 ден.')
  await page.locator('input[value="day"]').check()
  await page.getByTestId('gift-pay').click()
  await expect(page.locator('#recipientNames')).toBeFocused()
  await expect(page.locator('.gift-error')).toHaveCount(5)
  expect(sent).toHaveLength(0)

  await page.locator('#recipientNames').fill(' Ана и Марко ')
  await page.locator('#recipientEmail').fill('pair@example.com')
  await page.locator('#sendOn').fill('2099-06-20')
  await page.locator('#buyerName').fill('Тетка Марија')
  await page.locator('#buyerEmail').fill('buyer@example.com')
  await page.getByTestId('gift-pay').click()

  await expect(page).toHaveURL('http://bank.test/pay')
  expect(sent).toEqual([{ packageType: 'INV_PREMIUM', amount: 8999, buyerName: 'Тетка Марија', buyerEmail: 'buyer@example.com',
    recipientNames: 'Ана и Марко', recipientEmail: 'pair@example.com', message: null, lang: 'mk', sendOn: '2099-06-20' }])
  expect(bank).toContain('Details2=GIFTREF1')

  // The bank's return: first unknown, then paid. The buyer has no account.
  let asked = 0
  await page.route(`**/public/gifts/${TOKEN}`, (route) => {
    asked += 1
    return route.fulfill(ok(asked === 1 ? { ...GIFT, status: 'WAITING_PAYMENT', code: null, validUntil: null, editable: false } : GIFT))
  })
  await page.goto('/mk/dashboard/events/overview?ref=GIFTREF1')
  await expect(page).toHaveURL(new RegExp(`/mk/gift/${TOKEN}$`))
  await expect(page.getByTestId('gift-heading')).toHaveText('Го чекаме одговорот од банката')
  await expect(page.getByTestId('card-code')).toHaveText(CODE, { timeout: 10_000 })
  await expect(page.getByTestId('gift-heading')).toHaveText('Вашиот подарок е подготвен')
})

test('a changed price is shown and nothing is sent to the bank; what was typed stays after a reload', async ({ page }) => {
  await start(page)
  await page.route('**/public/gifts/checkout', (route) => route.fulfill(fail(409, 'CONFLICT_PRICE_CHANGED', { amount: '5499.00', currency: 'MKD' })))
  await page.goto('/mk/gift')
  await page.locator('#recipientNames').fill('Ана и Марко')
  await page.locator('#buyerName').fill('Марија')
  await page.locator('#buyerEmail').fill('buyer@example.com')
  await page.getByTestId('gift-pay').click()
  await expect(page.getByTestId('gift-failure')).toContainText('5.499 ден.')
  await expect(page.getByTestId('gift-total')).toHaveText('5.499 ден.')
  await expect(page.getByTestId('gift-pay')).toBeEnabled()
  await page.reload()
  await expect(page.locator('#recipientNames')).toHaveValue('Ана и Марко')
})

test('while sales are closed: "Наскоро", no link in the footer, not for search engines; an administrator can buy', async ({ page, browser }) => {
  const closed = { ...OPEN, salesOpen: false, canBuy: false }
  await start(page, { offer: closed })
  await page.goto('/mk/gift')
  await expect(page.getByTestId('gift-soon')).toContainText('Наскоро')
  await expect(page.locator('form.gift-form')).toHaveCount(0)
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
  await expect(page.locator('footer a[href$="/mk/gift"]')).toHaveCount(0)
  await shot(page, 'gift-soon-390')
  await page.goto('/mk/pricing')
  await expect(page.locator('h1').first()).toBeVisible()
  await expect(page.getByTestId('gift-band')).toHaveCount(0)

  const admin = await (await browser.newContext()).newPage()
  await start(admin, { offer: { ...closed, canBuy: true } })
  await signIn(admin, { userId: USER, eventId: EVENT, lang: 'mk', roles: ['ADMIN'] })
  let token = ''
  await admin.route('**/public/gifts/offer', (route) => {
    token = route.request().headers().authorization || ''
    return route.fulfill(ok({ ...closed, canBuy: true }))
  })
  await admin.goto('/mk/gift')
  await expect(admin.getByTestId('gift-admin-only')).toBeVisible()
  await expect(admin.getByTestId('gift-pay')).toBeEnabled()
  expect(token).toMatch(/^Bearer /)
  await admin.context().close()
})

test('while sales are open the prices and the footer lead to the gift page', async ({ page }) => {
  await start(page)
  await page.goto('/mk/pricing')
  await expect(page.getByTestId('gift-band')).toBeVisible()
  await expect(page.locator('footer a[href$="/mk/gift"]')).toHaveCount(1)
  await page.getByTestId('gift-band').getByRole('link').click()
  await expect(page.locator('h1')).toHaveText(TITLES.mk)
})

test("the buyer's page: a corrected address, sent now; an unknown link says so", async ({ page }) => {
  await start(page)
  const changes = []
  await page.route(`**/public/gifts/${TOKEN}`, (route) => {
    if (route.request().method() !== 'PUT') return route.fulfill(ok(GIFT))
    const body = route.request().postDataJSON()
    changes.push(body)
    return route.fulfill(ok({ ...GIFT, recipientEmail: body.recipientEmail, sentAt: '2027-01-12T09:00:00Z', resendsLeft: 4 }))
  })
  await page.goto(`/mk/gift/${TOKEN}`)
  await page.locator('#recipientEmail').fill('ana@example.com')
  await page.getByTestId('gift-send').click()
  await expect(page.getByTestId('gift-saved')).toContainText('Картичката тргнува')
  await expect(page.getByTestId('gift-delivery')).toContainText('12.01.2027')
  expect(changes).toEqual([{ recipientEmail: 'ana@example.com', message: GIFT.message, sendOn: null, sendNow: true }])

  await page.route('**/public/gifts/unknown', (route) => route.fulfill(fail(404, 'NOT_FOUND')))
  await page.goto('/mk/gift/unknown')
  await expect(page.getByTestId('gift-heading')).toHaveText('Нема подарок на оваа адреса')
})

// ── using the code ───────────────────────────────────────────────────────

async function packagesPage(page, { size = SIZES[0], lang = 'mk', type = 'INV_PRO', price = 4999 } = {}) {
  await start(page, { size })
  await page.route('**/public/packages/category/**', (route) => route.fulfill(json([
    { id: 'p1', packageType: type, name: type, price, currentPrice: price, currency: 'MKD', features: [] },
  ])))
  await signIn(page, { userId: USER, eventId: EVENT, lang, roles: ['USER'] })
  await page.goto(`/${lang}/dashboard/events/packages`)
}

const quote = (more) => ({ codeEndsIn: '9WDT', packageType: 'INV_PRO', validUntil: '2028-06-28', currency: 'MKD', ...more })

for (const lang of ['mk', 'sq', 'en']) {
  for (const size of SIZES) {
    test(`a gift for a higher package: the difference goes to the bank (${lang}, ${size.width} px)`, async ({ page }) => {
      await packagesPage(page, { size, lang, type: 'INV_PREMIUM', price: 8999 })
      const checks = []
      const redeems = []
      await page.route(`**/v1/api/events/${EVENT}/gift/check`, (route) => {
        checks.push(route.request().postDataJSON())
        return route.fulfill(ok(quote({ price: 8999, covered: 4999, due: 4000, lost: 0 })))
      })
      await page.route(`**/v1/api/events/${EVENT}/gift/redeem`, (route) => {
        redeems.push(route.request().postDataJSON())
        return route.fulfill(ok({ paid: false, reference: 'DIFF1', redirect: { paymentUrl: 'http://bank.test/pay', fields: { Details2: 'DIFF1' } } }))
      })
      await page.route('http://bank.test/pay', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: 'bank' }))

      // A code before a package: told what to do first.
      await page.getByTestId('gift-code').fill('ivy k7qm 3xpa 9wdt')
      await page.getByTestId('gift-check').click()
      await expect(page.getByTestId('gift-error')).toBeVisible()
      expect(checks).toHaveLength(0)

      await page.locator('.add-cart-btn').first().click()
      await page.getByTestId('gift-check').click()
      await expect(page.getByTestId('gift-due')).toHaveText('4000 MKD')
      await expect(page.getByTestId('gift-lost')).toHaveCount(0)
      await expect(page.locator('.discount-input')).toHaveCount(0)
      await noRawKeys(page)
      await noSideScroll(page)
      await shot(page, `redeem-difference-${lang}-${size.width}`)
      expect(checks[0]).toMatchObject({ code: 'ivy k7qm 3xpa 9wdt', packageTypes: ['INV_PREMIUM'] })

      await page.locator('.cart-checkout-btn').click()
      await expect(page).toHaveURL('http://bank.test/pay')
      expect(redeems).toHaveLength(1)
      expect(redeems[0]).toMatchObject({ amount: 4000, packageTypes: ['INV_PREMIUM'] })
    })
  }
}

test('a gift that covers everything: what is lost is said first, then the event is published without a bank', async ({ page }) => {
  await packagesPage(page, { type: 'INV_BASIC', price: 2999 })
  await page.route(`**/v1/api/events/${EVENT}/gift/check`, (route) => route.fulfill(ok(quote({ price: 2999, covered: 2999, due: 0, lost: 2000 }))))
  await page.route(`**/v1/api/events/${EVENT}/gift/redeem`, (route) => route.fulfill(ok({ paid: true, reference: 'FREE1', redirect: null })))
  await page.locator('.add-cart-btn').first().click()
  await page.getByTestId('gift-code').fill(CODE)
  await page.getByTestId('gift-check').click()
  await expect(page.getByTestId('gift-due')).toHaveText('0 MKD')
  await expect(page.getByTestId('gift-lost')).toContainText('2000 MKD')
  await expect(page.getByTestId('gift-lost')).toContainText('не се чува и не се враќа')
  await expect(page.locator('.cart-checkout-btn')).toHaveText(/Искористи го подарокот/)
  await shot(page, 'redeem-covered-mk-390')
  await page.locator('.cart-checkout-btn').click()
  await expect(page).toHaveURL(/\/mk\/payment\/result\?ref=FREE1/)
})

test('refused codes say why; a code used meanwhile leaves the cart as it was', async ({ page }) => {
  await packagesPage(page)
  let answer = fail(422, 'BR_GIFT_CODE_INVALID')
  await page.route(`**/v1/api/events/${EVENT}/gift/check`, (route) => route.fulfill(answer))
  await page.route(`**/v1/api/events/${EVENT}/gift/redeem`, (route) => route.fulfill(fail(409, 'CONFLICT_GIFT_USED')))
  await page.locator('.add-cart-btn').first().click()
  const box = page.getByTestId('gift-error')
  await page.getByTestId('gift-code').fill(CODE)
  await page.getByTestId('gift-check').click()
  await expect(box).toContainText('Кодот не е точен')
  answer = fail(422, 'BR_GIFT_EXPIRED', { expiredOn: '2026-12-01' })
  await page.getByTestId('gift-check').click()
  await expect(box).toContainText('01.12.2026')
  answer = fail(429, 'RATE_LIMITED')
  await page.getByTestId('gift-check').click()
  await expect(box).toContainText('Премногу погрешни кодови')

  answer = ok(quote({ price: 4999, covered: 4999, due: 0, lost: 0 }))
  await page.getByTestId('gift-check').click()
  await page.locator('.cart-checkout-btn').click()
  await expect(page.locator('.cart-error')).toContainText('веќе искористен')
  await expect(page.locator('.cart-total-amount')).toHaveText('4999 MKD')
  await expect(page.locator('.cart-item')).toHaveCount(1)
})

// ── the administrator ────────────────────────────────────────────────────

test('the admin list: end of the code only, send again, a later last day', async ({ page }) => {
  await start(page, { size: SIZES[1] })
  const row = {
    id: 'g1', status: 'ACTIVE', codeEndsIn: '9WDT', packageType: 'INV_PRO', amount: 4999, currency: 'MKD', buyerName: 'Марија',
    buyerEmail: 'buyer@example.com', recipientNames: 'Ана и Марко', recipientEmail: 'pair@example.com', sendOn: '2027-06-20', sentAt: null,
    paidAt: '2026-12-28T10:00:00', validUntil: '2028-06-28', usedAt: null, usedEventId: null, paymentId: 'pay1', createdAt: '2026-12-28T09:58:00',
  }
  const posts = []
  await page.route('**/v1/api/admin/gifts**', (route) => {
    const request = route.request()
    if (request.method() === 'GET') return route.fulfill(ok({ content: [row], totalElements: 1 }))
    posts.push([new URL(request.url()).pathname.split('/').pop(), request.postDataJSON()])
    return route.fulfill(ok({ ...row, validUntil: '2028-12-31' }))
  })
  await page.route('**/v1/api/admin/gifts/**', (route) => {
    const request = route.request()
    posts.push([new URL(request.url()).pathname.split('/').pop(), request.postDataJSON()])
    return route.fulfill(ok({ ...row, validUntil: request.url().endsWith('extend') ? '2028-12-31' : row.validUntil }))
  })
  await signIn(page, { userId: USER, eventId: 'none', lang: 'mk', roles: ['ADMIN'] })
  await page.goto('/mk/admin/payments')
  await page.getByTestId('gifts-link').click()
  await expect(page.getByTestId('gift-g1')).toContainText('••••9WDT')
  await shot(page, 'admin-gifts-1280')
  await page.getByTestId('send-couple').click()
  await expect(page.getByTestId('gift-notice')).toContainText('во редот за праќање')
  await page.getByTestId('extend').click()
  await page.getByTestId('gift-extend-save').click()
  await expect(page.locator('[role=dialog] [role=alert]')).toBeVisible()
  await page.getByTestId('gift-until').fill('2028-12-31')
  await page.getByTestId('gift-extend-save').click()
  await expect(page.getByTestId('gift-g1')).toContainText('31.12.2028')
  expect(posts).toEqual([['send', { to: 'COUPLE' }], ['extend', { until: '2028-12-31' }]])
})
