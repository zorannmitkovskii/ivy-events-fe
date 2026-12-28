import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { signIn } from './support/session.js'
import { openingIn, tapOpening } from './support/opening.js'

/**
 * Personal links end to end: the couple sends one, the guest answers on it, and
 * the door reads the guest's code with a camera. The API is stubbed.
 */

const mk = JSON.parse(readFileSync(new URL('../src/i18n/locales/mk.json', import.meta.url), 'utf8'))
const sq = JSON.parse(readFileSync(new URL('../src/i18n/locales/sq.json', import.meta.url), 'utf8'))
const QRCode = createRequire(import.meta.url)('qrcode')

const USER_ID = '11111111-1111-1111-1111-111111111111'
const EVENT_ID = '8924484d-ff82-43f2-b8e2-405813312db9'
const CODE = 'AbCdEfGhIjKlMnOpQrStUv'
const INVITATION = `http://localhost/mk/invitations/coastal-breeze?eventId=${EVENT_ID}`

const guest = (id, name, more = {}) => ({
  id, eventId: EVENT_ID, name, email: null, phoneNumber: null, note: null, tableNumber: null,
  inviteStatus: 'INVITED', isChild: false, dietaryPreferences: null, ...more,
})
const GUESTS = [
  guest('g-1', 'Агим'),
  guest('g-2', 'Ана', { email: 'ana@example.com' }),
  guest('g-3', 'Миа', { inviteStatus: 'CONFIRMED' }),
]

/** Answers by "METHOD path-ending"; everything else is an empty success. */
async function stub(page, answers) {
  const calls = []
  await page.route('**/v1/api/**', (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    calls.push({ method: request.method(), path, body: request.postDataJSON?.() })
    const key = Object.keys(answers).find((k) => {
      const [method, end] = k.split(' ')
      return method === request.method() && path.endsWith(end)
    })
    const answer = key ? answers[key] : null
    if (answer?.httpStatus) {
      return route.fulfill({ status: answer.httpStatus, contentType: 'application/json', body: JSON.stringify({ success: false, message: 'x' }) })
    }
    const bare = ['/v1/api/guests', '/events/workspace', '/event-tables'].some((end) => path.endsWith(end))
    const body = bare ? (answer ?? []) : { success: true, message: null, data: answer }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
  })
  return calls
}

const DASHBOARD = {
  'GET /v1/api/guests': GUESTS,
  [`GET /events/${EVENT_ID}`]: { id: EVENT_ID, name: 'Ана и Марко', status: 'ACTIVE', invitationUrl: INVITATION },
  'GET /guest-links': [{ guestId: 'g-1', kind: 'INVITE', via: 'VIBER', sentAt: '2026-12-20T10:00:00Z' }],
}

test('the couple sends a guest their own link through Viber', async ({ page }) => {
  const calls = await stub(page, {
    ...DASHBOARD,
    'POST /guest-links/g-1': { code: CODE, name: 'Агим', phone: null, language: 'sq' },
  })
  await signIn(page, { userId: USER_ID, eventId: EVENT_ID, roles: ['USER'] })
  await page.goto('/mk/dashboard/events/guests')

  const row = page.locator('tbody tr', { hasText: 'Агим' }).first()
  await expect(row.getByTestId('guest-sent')).toContainText('Покана:')
  await row.getByTestId('guest-send').click()

  await expect(page.getByTestId('send-link-url')).toContainText(`/sq/invitations/coastal-breeze?eventId=${EVENT_ID}&g=${CODE}`)
  await expect(page.getByTestId('send-link-message')).toHaveValue(/Agim|Агим/)
  await expect(page.getByTestId('send-viber')).toHaveAttribute('href', /^viber:\/\/forward\?text=/)

  await page.getByTestId('send-viber').evaluate((a) => a.addEventListener('click', (e) => e.preventDefault()))
  await page.getByTestId('send-viber').click()
  await expect.poll(() => calls.find((c) => c.path.endsWith('/g-1/sent'))?.body).toEqual({ kind: 'REMINDER', via: 'VIBER' })
})

test('reminding emails those with an address and lists the others', async ({ page }) => {
  await stub(page, { ...DASHBOARD, 'POST /rsvp-reminders/send-now': { sent: 1, withoutEmail: 1, recentlyReminded: 0 } })
  await signIn(page, { userId: USER_ID, eventId: EVENT_ID, roles: ['USER'] })
  await page.goto('/mk/dashboard/events/guests')
  await expect(page.locator('tbody tr', { hasText: 'Агим' }).first()).toBeVisible()

  await page.getByTestId('guests-remind').click()
  await expect(page.getByTestId('remind').locator('li')).toHaveText([/Агим/])
  await page.getByTestId('remind-email').click()
  await expect(page.getByTestId('remind-result')).toHaveText('Пратени потсетници: 1.')
})

test('a guest answers on their own link, in their own language', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  const calls = await stub(page, {
    'POST /guest-link/open': { eventId: EVENT_ID, people: [{ guestId: 'g-1', name: 'Агим', child: false, status: 'INVITED' }] },
  })
  await page.goto(`/mk/invitations/coastal-breeze?eventId=${EVENT_ID}&g=${CODE}`)

  await page.getByTestId('invitation-languages').getByText('SQ').click()
  await expect(page).toHaveURL(new RegExp(`/sq/invitations/coastal-breeze\\?.*g=${CODE}`))
  await expect(page.locator('html')).toHaveAttribute('lang', 'sq')

  // The envelope is drawn again in the language chosen.
  await expect(openingIn(page).locator('#skip')).toHaveText(sq.invitation.skipIntro)
  await tapOpening(page)
  const form = page.locator('form.form')
  await form.scrollIntoViewIfNeeded()
  // Only the answer is asked at first; the person on the link is named with it.
  await form.locator('label.radio-card', { has: page.locator('input[value="accept"]') }).click()
  await expect(form.getByText('Агим')).toBeVisible()
  await form.locator('button.submit-btn').click()

  await expect(page).toHaveURL(/\/sq\/rsvp-success/)
  const reply = calls.find((c) => c.path.endsWith('/guest-link/reply'))
  expect(reply.body).toMatchObject({ code: CODE, language: 'sq', people: [{ guestId: 'g-1', attending: true }], companions: [] })
  expect(calls.some((c) => c.path.endsWith('/public/guests'))).toBe(false)
})

test('the entry pass shows a QR, and a withdrawn one says so', async ({ page }) => {
  await stub(page, { 'POST /guest-link/entry': { eventName: 'Ана и Марко', names: ['Агим', 'Дрита'], token: 'door-token' } })
  await page.goto(`/mk/pass?c=${CODE}`)
  await expect(page.getByTestId('entry-pass')).toContainText('Агим, Дрита')
  await expect(page.getByTestId('entry-qr')).toBeVisible()

  await page.unroute('**/v1/api/**')
  await stub(page, { 'POST /guest-link/entry': { httpStatus: 403 } })
  await page.reload()
  await expect(page.getByTestId('entry-refused')).toBeVisible()
})

/** The camera is a canvas with the guest's code drawn on it. */
async function cameraShowing(page, text) {
  const image = await QRCode.toDataURL(text, { width: 400, margin: 4 })
  await page.addInitScript((src) => {
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = Object.assign(document.createElement('canvas'), { width: 640, height: 480 })
      const img = new Image()
      img.src = src
      await img.decode()
      const draw = () => {
        const context = canvas.getContext('2d')
        context.fillStyle = '#ddd'
        context.fillRect(0, 0, 640, 480)
        context.drawImage(img, 120, 40)
      }
      draw()
      setInterval(draw, 50)
      return canvas.captureStream(20)
    }
  }, image)
}

test('the door scans a code with the camera', async ({ page }) => {
  await cameraShowing(page, 'door-token')
  const calls = await stub(page, {
    ...DASHBOARD,
    'POST /check-in/scan': { outcome: 'OK', guests: [{ guestId: 'g-3', name: 'Миа', partySize: 1 }] },
  })
  await signIn(page, { userId: USER_ID, eventId: EVENT_ID, roles: ['USER'] })
  await page.goto('/mk/dashboard/events/check-in')

  await page.getByTestId('camera-start').click()
  await expect.poll(() => calls.find((c) => c.path.endsWith('/check-in/scan'))?.body).toEqual({ token: 'door-token' })
  await expect(page.getByTestId('camera-start')).toBeVisible()
})

test('without the add-on the door is told, and sent to the add-ons', async ({ page }) => {
  await cameraShowing(page, 'door-token')
  await stub(page, { ...DASHBOARD, 'POST /check-in/scan': { httpStatus: 422 } })
  await signIn(page, { userId: USER_ID, eventId: EVENT_ID, roles: ['USER'] })
  await page.goto('/mk/dashboard/events/check-in')

  await page.getByTestId('camera-start').click()
  await expect(page.getByText(mk.checkin.outcome.ADDON_NEEDED)).toBeVisible()
  await expect(page.getByRole('link', { name: mk.checkin.seeAddOn })).toHaveAttribute('href', /events\/packages/)
})

test('the wall fits one screen and invites guests to add photos', async ({ page }) => {
  const pixel = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'
  await stub(page, {
    'GET /wall': Array.from({ length: 11 }, (_, i) => ({ id: `w-${i}`, type: 'PHOTO', contributorName: null, body: null, mediaKey: pixel })),
    'GET /contributions/settings': { enabledTypes: ['PHOTO'], maxMediaBytes: 1, showGalleryPhotos: true },
  })
  await page.goto(`/mk/wall?event=${EVENT_ID}`)
  await expect(page.locator('.tile')).toHaveCount(8)
  await expect(page.getByTestId('wall-upload')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight)).toBe(true)
})

test('the couple puts gallery photos on the wall', async ({ page }) => {
  const calls = await stub(page, {
    ...DASHBOARD,
    [`GET /events/${EVENT_ID}/contributions`]: [],
    'GET /contributions/settings': { enabledTypes: ['PHOTO'], maxMediaBytes: 26214400, showGalleryPhotos: false },
  })
  await signIn(page, { userId: USER_ID, eventId: EVENT_ID, roles: ['USER'] })
  await page.goto('/mk/dashboard/events/contributions')

  await page.getByTestId('wall-gallery-photos').check()
  await expect.poll(() => calls.find((c) => c.method === 'PUT')?.body?.showGalleryPhotos).toBe(true)
  await expect(page.getByTestId('wall-open')).toHaveAttribute('href', `/mk/wall?event=${EVENT_ID}`)
})
