/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** Answering on a page of its own, without an invitation from Ivy (AG-30). */

const EVENT = '8924484d-ff82-43f2-b8e2-405813312db9'
const page0 = { event: 'Јубилеј на Бршлен', eventI18n: null, date: '2027-06-12', closesAt: '2027-06-01T23:59:00', closed: false, seatsLeft: 2, asksMeals: true }
const shot = async (page, name) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true })
const fits = async (page, width) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)

async function answers(page, width, given) {
  const sent = []
  await page.setViewportSize({ width, height: 900 })
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route('**/v1/api/**', (route) => {
    const request = route.request()
    const at = new URL(request.url()).pathname
    const ask = `${request.method()} ${at.split('/v1/api')[1]}`
    if (request.method() !== 'GET') sent.push([ask, request.postData() ? request.postDataJSON() : null])
    const answer = typeof given[ask] === 'function' ? given[ask]() : given[ask]
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (answer?.refused) return json({ success: false, data: answer.refused }, answer.refused.status)
    if (answer !== undefined) return json({ success: true, data: answer })
    if (at.endsWith(`/events/${EVENT}`)) return json({ id: EVENT, name: 'Јубилеј на Бршлен', categoryType: 'CORPORATE', status: 'DRAFT', date: '2027-06-12' })
    if (/\/(events|guests|event-tables|workspace)$/.test(at)) return json([])
    return json({ success: true, data: null })
  })
  return sent
}

for (const width of [1280, 375]) {
  test(`a guest answers with a companion and a meal, and is told when the seats run out (${width})`, async ({ page }) => {
    const at = `/public/rsvp/${EVENT}`
    let full = true
    const sent = await answers(page, width, { [`GET ${at}`]: page0,
      [`POST ${at}`]: () => full ? { refused: { status: 422, errorCode: 'BR_VALIDATION_FAILED', message: 'x', validationErrors: { seats: '1' } } } : { ...page0, seatsLeft: 0 } })
    await page.goto(`/mk/rsvp/${EVENT}`)
    await expect(page.getByTestId('rsvp-seats')).toContainText('2')
    await page.getByText('Со радост прифаќам').or(page.locator('.radio-card').first()).first().click()
    await page.locator('.guest-card input[type=text]').first().fill('Петар Петров')
    await page.locator('.add-guest-btn').click()
    await page.locator('.guest-card').nth(1).locator('input[type=text]').first().fill('Ана Петрова')
    await page.locator('.guest-card').nth(1).locator('select').selectOption('vegan')
    await shot(page, `rsvp-page-${width}`)
    await fits(page, width)
    await page.locator('.rsvp-form button[type=submit]').click()
    await expect(page.locator('.rsvp-form')).toContainText('Слободни се уште 1')
    full = false
    await page.locator('.rsvp-form button[type=submit]').click()
    await expect(page.getByTestId('rsvp-seats')).toContainText('0')
    expect(sent.at(-1)[1]).toMatchObject({ coming: true, people: [{ name: 'Петар Петров' }, { name: 'Ана Петрова', dietary: 'vegan' }] })
  })

  test(`the agency buys the page, then shares its link and sets the seats (${width})`, async ({ page }) => {
    const at = `/events/${EVENT}/rsvp-page`
    let settings = { included: false, price: 490, currency: 'MKD', capacity: null, coming: 0, closesAt: null }
    const sent = await answers(page, width, { [`GET ${at}`]: () => settings, [`PUT ${at}`]: { ...settings, included: true, price: null, capacity: 80, coming: 12 },
      [`GET /events/${EVENT}/add-ons`]: { packages: [], owned: [], upgradeCredits: {}, notSold: [], onSale: [{ id: 'a-3', nameI18n: { mk: 'RSVP страница' }, price: 490, currency: 'MKD', kind: 'FEATURE', feature: 'RSVP_PAGE', packages: [], repeatable: false }] } })
    await signIn(page, { userId: '11111111-1111-1111-1111-111111111111', eventId: EVENT, roles: ['USER', 'AGENCY'] })
    await page.goto('/mk/dashboard/events/guests')
    await expect(page.getByTestId('rsvp-page-buy')).toContainText('490')
    await page.getByTestId('rsvp-page-buy').click()
    await expect(page.getByTestId('add-on-a-3')).toBeVisible()

    settings = { ...settings, included: true, price: null, coming: 12 }
    await page.goto('/mk/dashboard/events/guests')
    await page.getByTestId('rsvp-page-card').locator('summary').click()
    await expect(page.getByTestId('rsvp-page-card')).toContainText(`/mk/rsvp/${EVENT}`)
    await page.getByTestId('rsvp-page-capacity').fill('80')
    await page.getByTestId('rsvp-page-card').locator('form button').click()
    await expect(page.getByTestId('rsvp-page-card')).toContainText('12 од 80')
    expect(sent.at(-1)[1]).toEqual({ capacity: 80 })
    await shot(page, `rsvp-card-${width}`)
    await fits(page, width)
  })
}

test('a page that was not bought says so', async ({ page }) => {
  await answers(page, 375, { [`GET /public/rsvp/${EVENT}`]: { refused: { status: 404 } } })
  await page.goto(`/mk/rsvp/${EVENT}`)
  await expect(page.getByRole('alert')).toContainText('не постои')
})
