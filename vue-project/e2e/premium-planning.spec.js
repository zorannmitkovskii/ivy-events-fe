import { Buffer } from 'node:buffer'
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** The calendar, the inspiration board, the couple's playlist, and the QR page where a guest finds their table. */

const EVENT_ID = '8924484d-ff82-43f2-b8e2-405813312db9'
const today = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

/** Answers by path; what is not listed is an empty success. */
async function answer(page, answers) {
  await page.route('**/v1/api/**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    const key = Object.keys(answers).find((each) => path.endsWith(each))
    if (key) return answers[key](route, request)
    if (path.endsWith('/events/workspace')) return route.fulfill({ json: [] })
    return route.fulfill({ json: { success: true, data: null } })
  })
  await page.addInitScript(() => {
    localStorage.setItem('cookie_consent', 'declined')
    localStorage.setItem('cookie_consent_version', '2')
  })
}
const ok = (route, data) => route.fulfill({ json: { success: true, data } })
const signedIn = (page) => signIn(page, { userId: '11111111-1111-1111-1111-111111111111', eventId: EVENT_ID, roles: ['USER'] })

test('a payment is written in the calendar from the menu', async ({ page }) => {
  const items = []
  await answer(page, {
    '/calendar': (route, request) => {
      if (request.method() === 'POST') items.push({ id: 'c1', ...request.postDataJSON() })
      return ok(route, request.method() === 'POST' ? items[0] : { currency: 'MKD', items })
    },
  })
  await signedIn(page)
  await page.goto('/mk/dashboard/events/overview')
  await page.getByRole('link', { name: 'Календар', exact: true }).click()
  await page.getByTestId('calendar-add').click()
  await page.getByRole('button', { name: 'Плаќање' }).click()
  await page.getByTestId('entry-title').fill('Капар за фотограф')
  await page.getByTestId('entry-amount').fill('12000')
  await page.getByRole('button', { name: 'Зачувај' }).click()

  await expect(page.getByTestId('calendar-list')).toContainText('Капар за фотограф')
  expect(items[0]).toMatchObject({ kind: 'PAYMENT', day: today(), amount: 12000, place: null })
})

test('a picture and a note go on the inspiration board', async ({ page }) => {
  let form = ''
  await answer(page, {
    '/moodboard/images': (route, request) => {
      form = request.headers()['content-type']
      return ok(route, { id: 'm1', imageUrl: '/favicon.ico', note: null })
    },
    '/moodboard': (route, request) => (request.method() === 'POST'
      ? ok(route, { id: 'm2', ...request.postDataJSON() }) : ok(route, [])),
  })
  await signedIn(page)
  await page.goto('/mk/dashboard/events/moodboard')
  await expect(page.getByText('Таблата е празна')).toBeVisible()
  await page.getByTestId('moodboard-file').setInputFiles({ name: 'a.jpg', mimeType: 'image/jpeg', buffer: Buffer.from([1]) })
  await expect(page.getByTestId('moodboard-item')).toHaveCount(1)
  expect(form).toContain('multipart/form-data; boundary')
  await page.getByTestId('moodboard-words').fill('Божури на масите')
  await page.getByTestId('moodboard-words').press('Enter')
  await expect(page.getByTestId('moodboard-item')).toHaveCount(2)
})

test('songs from a file join the list the DJ downloads', async ({ page }) => {
  let saved = { spotifyId: null, url: null, songs: [] }
  let auth = ''
  await page.route('https://open.spotify.com/**', (route) => route.fulfill({ contentType: 'text/html', body: '' }))
  await answer(page, {
    '/playlist': (route, request) => {
      if (request.method() === 'PUT') saved = { spotifyId: '37i9dQZF1DXcBWIGoYBM5M', ...request.postDataJSON() }
      return ok(route, saved)
    },
    '/contributions': (route) => ok(route, []),
    '/contributions/settings': (route) => ok(route, { enabledTypes: [] }),
    '/music/export': (route, request) => {
      auth = request.headers().authorization
      return route.fulfill({ contentType: 'application/octet-stream', body: 'xlsx' })
    },
  })
  await signedIn(page)
  await page.goto('/mk/dashboard/events/contributions')
  await expect(page.getByTestId('music-export')).toHaveCount(0)
  await page.getByTestId('playlist-link').fill('https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M')
  await page.getByTestId('playlist-link').press('Enter')
  await expect(page.locator('iframe.player')).toHaveAttribute('src', /embed\/playlist\/37i9/)
  await page.getByTestId('playlist-file').setInputFiles({
    name: 'p.csv', mimeType: 'text/csv', buffer: Buffer.from('Track Name,Artist Name(s)\n"Јовано, Јованке",Леб и сол\n'),
  })
  await expect(page.getByTestId('playlist')).toContainText('Јовано, Јованке · Леб и сол')

  const download = page.waitForEvent('download')
  await page.getByTestId('music-export').click()
  expect((await download).suggestedFilename()).toBe('music-requests.xlsx')
  expect(auth).toMatch(/^Bearer /)
})

test('a guest finds their table by name, without signing in', async ({ page }) => {
  let asked = null
  await answer(page, {})
  await page.route('**/public/guests/table-info**', (route) => {
    asked = new URL(route.request().url()).searchParams
    return route.fulfill({ json: [{ name: 'Ана Петрова', tableNumber: 'Маса 4' }], headers: { 'access-control-allow-origin': '*' } })
  })
  await page.goto(`/mk/table-lookup?eventId=${EVENT_ID}`)
  await page.locator('.table-lookup input').fill('Петр')
  await expect(page.locator('.result-card')).toContainText('Маса 4')
  expect(asked.get('eventId')).toBe(EVENT_ID)
})
