import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** TD-20 — the invitation filmed (?video=1), and the card in the dashboard. The API is stubbed. */

const ID = '11111111-1111-4111-8111-111111111111'
const json = (data) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(data) })
const invitation = (page) => page.locator('[data-testid="animated-invitation"] iframe').first().contentFrame()

async function film(page, { theme = {}, query = '', lang = 'mk' } = {}) {
  const asked = []
  await page.setViewportSize({ width: 405, height: 720 })
  page.on('request', (r) => asked.push(`${r.method()} ${r.url()}`))
  await page.route('**/v1/api/**', (r) => r.fulfill(json(null)))
  await page.route('**/public/**', (r) => r.fulfill(json(null)))
  await page.route('**/public/invitation-page/**', (r) => r.fulfill(json({
    event: { id: ID, status: 'ACTIVE', date: '2099-06-24', startDate: '2099-06-24T16:00:00+02:00', timezone: 'Europe/Skopje', coupleNames: { bride: 'Елена', groom: 'Игор' } },
    invitationName: 'kintsugi', entry: { type: 'intro', design: 'w2-kintsugi' }, theme,
    location: { venueName: 'Вила Џумајлија', city: 'Охрид' }, agenda: [], ourStory: [], ourStoryImages: [], weddingDetails: [],
  })))
  await page.goto(`/${lang}/invitations/kintsugi?eventId=${ID}&video=1${query}`)
  return asked
}

test('plays by itself, without anything that is not the invitation, and ends with the card', async ({ page }) => {
  test.setTimeout(90_000)
  await page.addInitScript((id) => {
    localStorage.setItem(`ivy_entry_seen_${id}`, '1')
  }, ID)
  const asked = await film(page, { query: '&g=some-guest', theme: { music: { track: 'air' } } })
  // The opening is there although this browser has seen it.
  await expect(page.getByTestId('animated-intro').locator('iframe')).toBeAttached()

  const end = page.getByTestId('video-end')
  await expect(invitation(page).locator('[data-sec="hero"]').first()).toBeInViewport({ timeout: 30_000 })
  await expect(page.getByTestId('sound-toggle')).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('.cookie-consent, [data-testid="cookie-consent"], [data-testid="invitation-languages"]')).toHaveCount(0)
  for (const left of ['count', 'rsvp', 'gallery', 'story']) {
    await expect(invitation(page).locator(`[data-sec="${left}"]:visible`)).toHaveCount(0)
  }
  await expect(invitation(page).locator('[data-sec="program"]').first()).toBeInViewport({ timeout: 30_000 })
  await expect(invitation(page).locator('[data-sec="program"] :is(a, button):visible')).toHaveCount(0)

  await expect(end).toBeVisible({ timeout: 30_000 })
  await expect(end).toContainText('Елена')
  // No address was handed over (only the renderer does that), so none is asked to be opened.
  await expect(end).not.toContainText('Отвори ја поканата')
  await expect(end).toContainText('IvyEvents.mk')

  expect(asked.filter((r) => /site-events|googletagmanager|guest-link|some-guest(?!$)/.test(r) && !r.includes('/invitations/'))).toEqual([])
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => /date_seen|session/.test(k)))).toEqual([])
})

test('a date to be scratched off stays covered to the end', async ({ page }) => {
  test.setTimeout(90_000)
  await film(page, { theme: { scratchDate: true } })
  const field = invitation(page).locator('canvas.ivg-pole')
  await expect(field).toBeVisible({ timeout: 30_000 })
  await expect(invitation(page).locator('.ivg-kopce')).toBeHidden()
  await expect(page.getByTestId('video-end')).toBeVisible({ timeout: 30_000 })
  await expect(field).toHaveCount(1)
  expect(await invitation(page).locator('body').evaluate(() => window.scrollY)).toBe(0)
  await expect(page.getByTestId('video-end')).not.toContainText('2099')
})

test('an invitation that could not be read is never ready to be filmed', async ({ page }) => {
  await film(page)
  await page.route('**/public/invitation-page/**', (r) => r.fulfill({ status: 500, body: '' }))
  await page.reload()
  await page.waitForTimeout(6000)
  expect(await page.evaluate(() => !!window.__ivyVideo?.ready)).toBe(false)
})

for (const lang of ['mk', 'sq', 'en']) {
  test(`the card on a phone, ${lang}: asked for, made, downloaded`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
    const fresh = { available: true, published: true, supported: true, remaining: 3, limit: 3, current: null, ready: null }
    let state = fresh
    const asked = []
    await page.route('**/v1/api/**', (route) => {
      const request = route.request()
      const path = new URL(request.url()).pathname
      if (path.endsWith('/video/file')) return route.fulfill({ contentType: 'video/mp4', body: 'mp4' })
      if (path.endsWith('/video')) {
        if (request.method() === 'POST') {
          asked.push(request.postDataJSON())
          state = { ...fresh, current: { status: 'QUEUED', music: 'air', ahead: 0, night: false } }
        }
        return route.fulfill(json({ success: true, data: state }))
      }
      const data = path.endsWith(`/events/${ID}`) ? { id: ID, name: 'Ана и Марко', status: 'ACTIVE', categoryType: 'WEDDING' } : null
      const bare = ['/events/workspace', '/v1/api/guests', '/event-tables'].some((end) => path.endsWith(end))
      return route.fulfill(json(bare ? [] : { success: true, data }))
    })
    await signIn(page, { userId: '11111111-1111-1111-1111-111111111111', eventId: ID, lang, roles: ['USER'] })
    await page.goto(`/${lang}/dashboard/events/invitation-links`)

    const card = page.getByTestId('invitation-video')
    await card.getByTestId('video-music').selectOption('air')
    await card.getByTestId('video-make').click()
    await expect(card.getByTestId('video-progress')).toContainText('4')
    expect(asked).toEqual([{ music: 'air' }])
    expect(await card.evaluate((el) => el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().right <= innerWidth)).toBe(true)

    state = { ...fresh, remaining: 2, ready: { id: 'v1', music: 'air', stale: true, readyAt: '2099-01-01T10:00:00Z', expiresAt: '2099-01-31T10:00:00Z' } }
    await page.reload()
    await expect(card.getByTestId('video-stale')).toBeVisible()
    const file = page.waitForEvent('download')
    await card.getByTestId('video-download').click()
    expect((await file).suggestedFilename()).toBe('pokana.mp4')
    await card.scrollIntoViewIfNeeded()
    await card.screenshot({ path: test.info().outputPath(`card-${lang}.png`) })
  })
}

test('no card where no videos are made', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route('**/v1/api/**', (route) => {
    const path = new URL(route.request().url()).pathname
    const data = path.endsWith('/video') ? { available: false } : path.endsWith(`/events/${ID}`) ? { id: ID, name: 'А', status: 'ACTIVE', categoryType: 'WEDDING' } : null
    const bare = ['/events/workspace', '/v1/api/guests', '/event-tables'].some((end) => path.endsWith(end))
    return route.fulfill(json(bare ? [] : { success: true, data }))
  })
  await signIn(page, { userId: '11111111-1111-1111-1111-111111111111', eventId: ID, lang: 'mk', roles: ['USER'] })
  await page.goto('/mk/dashboard/events/invitation-links')
  await expect(page.locator('.link-card').first()).toBeVisible()
  await expect(page.getByTestId('invitation-video')).toHaveCount(0)
})
