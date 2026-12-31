/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** From an event to the directory and back to that event (VD-02, VD-12, VD-14). */
const EVENT = '11111111-1111-1111-1111-111111111111'
const VENDOR = { id: 'v-1', slug: 'studio', name: 'Студио Сина', type: 'PHOTOGRAPHY', city: 'Скопје', values: {}, fields: [] }

async function stub(page, { listed = true, directory = true, intake = true } = {}) {
  const sent = []
  await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
  await page.route('**/v1/api/**', (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace('/v1/api', '')
    const ok = (data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, message: null, data }) })
    if (request.method() !== 'GET') sent.push({ path, body: request.postDataJSON() })
    if (path === '/public/vendor-surfaces') return ok({ directory, intake })
    if (path === '/public/vendors') return ok({ content: listed ? [VENDOR] : [], totalElements: listed ? 1 : 0, totalPages: listed ? 1 : 0 })
    if (path === '/public/vendors/studio') return ok(VENDOR)
    if (path === '/public/vendor-types') return ok([{ code: 'PHOTOGRAPHY', active: true }])
    if (path.startsWith('/public/')) return ok([])
    if (path === `/events/${EVENT}`) return ok({ id: EVENT, name: 'Ана и Марко', date: '2027-06-12', location: 'Охрид' })
    if (path === `/events/${EVENT}/vendor-contacts`) {
      return ok(request.method() === 'POST' ? [{ id: 'c-1', ...request.postDataJSON() }] : [])
    }
    if (path === '/inquiries/sent' || path.endsWith('/quotes')) return ok([])
    return ok(null)
  })
  return sent
}

const shot = async (page, name) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }) }

test('an empty directory leads back to the event, where a known vendor is written down', async ({ page }) => {
  const sent = await stub(page, { listed: false })
  await signIn(page, { eventId: EVENT, lang: 'mk', roles: ['USER'] })
  await page.goto(`/mk/vendors?event=${EVENT}`)
  await expect(page.getByTestId('directory-back')).toBeVisible()
  await shot(page, 'vd02')
  await page.getByTestId('directory-own-contact').click()
  const contacts = page.getByTestId('vendor-contacts')
  await contacts.getByLabel(/^Име/).fill('Фото Сина')
  await contacts.getByLabel(/^Дејност/).selectOption('PHOTOGRAPHY')
  await contacts.getByRole('button', { name: 'Зачувај' }).click()
  await expect(contacts.getByRole('alert')).toContainText('телефон или е-пошта')
  await contacts.getByLabel(/^Телефон/).fill('070 111 222')
  await contacts.getByRole('button', { name: 'Зачувај' }).click()
  await expect(contacts.getByRole('listitem')).toContainText('Фото Сина')
  await shot(page, 'vd12')
  expect(sent.find((one) => one.path.endsWith('/vendor-contacts')).body.phone).toBe('070 111 222')
})

test('the request goes out for the event it was started from', async ({ page }) => {
  const sent = await stub(page)
  await signIn(page, { eventId: EVENT, lang: 'mk', roles: ['USER'] })
  await page.goto(`/mk/vendors?event=${EVENT}`)
  await page.getByRole('link', { name: /Студио Сина/ }).click()
  await page.getByRole('button', { name: 'Побарај понуда' }).first().click()
  await expect(page.getByTestId('inquiry-shares')).toContainText('Ана и Марко')
  await shot(page, 'vd14')
  await page.locator('form').getByLabel(/Твоето име/).fill('Ана')
  await page.locator('form textarea').last().fill('Цел ден')
  await page.locator('form').getByRole('button', { name: 'Испрати' }).click()
  await expect.poll(() => sent.find((one) => one.path === '/vendors/v-1/inquiries')?.body.eventId).toBe(EVENT)
})

test('with both switches off nobody is invited to join', async ({ page }) => {
  await stub(page, { listed: false, directory: false, intake: false })
  await page.goto('/mk/vendors')
  await expect(page.getByText('Именикот сè уште не е отворен.')).toBeVisible()
  await expect(page.locator('a[href$="/become-vendor"]')).toHaveCount(0)
  await shot(page, 'vd31')
  await page.goto('/mk/become-vendor')
  // Signed out it is the sign-up, without the vendor choice.
  await expect(page.getByRole('radio', { name: /Агенција/ })).toBeVisible()
  await expect(page.getByRole('radio', { name: /Добавувач/ })).toHaveCount(0)
})
