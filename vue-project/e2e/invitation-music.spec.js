import { test, expect } from '@playwright/test'
import { openSection } from './support/editor.js'
import { openingIn, tapOpening } from './support/opening.js'

/** TD-07 §8 — the song: only after the tap, off with one button, chosen in "Appearance". */

const ID = '11111111-1111-4111-8111-111111111111'
const json = (data) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(data) })

/** Every Audio the page makes, and whether it plays. */
async function watchAudio(page) {
  await page.addInitScript(() => {
    localStorage.setItem('cookie_consent', 'rejected')
    if (window !== window.top) return
    window.__songs = []
    const Real = window.Audio
    window.Audio = function (src) { const a = new Real(src); window.__songs.push(a); return a }
  })
}
const songs = (page) => page.evaluate(() => window.__songs.map((a) => ({ src: new URL(a.src).pathname, on: !a.paused && a.currentTime > 0 })))

async function guest(page, { design = 'coastal-breeze', entry = { type: 'envelope' }, track = 'evening' } = {}) {
  await watchAudio(page)
  await page.route('**/v1/api/**', (r) => r.fulfill(json(null)))
  await page.route('**/public/**', (r) => r.fulfill(json(null)))
  await page.route('**/public/invitation-page/**', (r) => r.fulfill(json({
    event: { id: ID, status: 'ACTIVE', date: '2099-06-24', startDate: '2099-06-24T16:00:00+02:00', timezone: 'Europe/Skopje', coupleNames: { bride: 'Елена', groom: 'Игор' } },
    invitationName: design, entry, theme: { music: track ? { track } : null },
  })))
  await page.goto(`/mk/invitations/${design}?eventId=${ID}`)
}

for (const [name, options, root] of [
  ['the envelope', {}, 'entry-intro'],
  ['an animated design', { design: 'ohrid', entry: { type: 'intro', design: 'waves' } }, 'animated-intro'],
]) {
  test(`${name}: silent until the tap, then it plays; the button turns it off and it stays off`, async ({ page }) => {
    await guest(page, options)
    const frame = page.locator(`[data-testid="${root}"] iframe`).contentFrame()
    await expect(frame.locator('#skip')).toBeVisible()
    await page.waitForTimeout(500)
    expect(await songs(page)).toEqual([])
    await expect(page.getByTestId('sound-toggle')).toHaveCount(0)

    await frame.locator('body').click({ force: true })
    await expect.poll(() => songs(page)).toEqual([{ src: '/music/evening.mp3', on: true }])
    const sound = page.getByTestId('sound-toggle')
    await expect(sound).toHaveAttribute('aria-pressed', 'true')
    await sound.click()
    await expect(sound).toHaveAttribute('aria-pressed', 'false')
    expect((await songs(page))[0].on).toBe(false)

    // The button stays while the opening still plays; reload once it is over.
    await expect(page.locator(`[data-testid="${root}"] iframe`)).toHaveCount(0, { timeout: 15000 })
    // Back in the same visit: straight in, silent, with a button to turn it on.
    await page.reload()
    await expect(sound).toContainText('Пушти музика')
    expect(await songs(page)).toEqual([])
  })
}

test('typography: "Skip" is a tap too', async ({ page }) => {
  await guest(page, { entry: { type: 'typography' } })
  await page.getByTestId('entry-skip').click()
  await expect.poll(() => songs(page)).toEqual([{ src: '/music/evening.mp3', on: true }])
})

test('the author is named at the bottom, in both kinds of design', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await guest(page)
  await openingIn(page).locator('#skip').click()
  await expect(page.getByTestId('music-credit')).toContainText('Kevin MacLeod (incompetech.com), CC BY 4.0')
  await page.goto('about:blank')
  await page.unrouteAll()
  await guest(page, { design: 'ohrid', entry: { type: 'intro', design: 'waves' } })
  await expect(page.locator('[data-testid="animated-invitation"] iframe').first().contentFrame().locator('[data-music-credit]'))
    .toContainText('Kevin MacLeod (incompetech.com), CC BY 4.0')
})

async function tapAnimated(page) {
  const frame = page.locator('[data-testid="animated-intro"] iframe').contentFrame()
  await expect(frame.locator('#skip')).toBeVisible()
  await frame.locator('body').click({ force: true })
}

test("a design's demo plays its own song after the tap; the catalogue's preview is silent and nothing is saved", async ({ page }) => {
  await watchAudio(page)
  await page.goto('/mk/invitations/ohrid')
  await page.waitForTimeout(500)
  expect(await songs(page)).toEqual([])
  await tapAnimated(page)
  await expect.poll(() => songs(page)).toEqual([{ src: '/music/canon-in-d.mp3', on: true }])
  expect(await page.evaluate(() => JSON.stringify(Object.values(localStorage)))).not.toContain('canon-in-d')
  await page.goto('/mk/invitations/bday-disco')
  await tapAnimated(page)
  await expect.poll(() => songs(page)).toEqual([{ src: '/music/heartwarming.mp3', on: true }])
  await page.goto('/mk/invitations/ohrid?embed=1&preview=1')
  await expect(page.getByTestId('sample-preview-badge')).toBeVisible()
  await expect(page.getByTestId('sound-toggle')).toHaveCount(0)
})

test('no song: no button and no credit', async ({ page }) => {
  await guest(page, { track: null })
  await tapOpening(page)
  await expect(page.locator('#rsvp-section')).toBeVisible({ timeout: 12000 })
  await expect(page.getByTestId('sound-toggle')).toHaveCount(0)
  await expect(page.getByTestId('music-credit')).toHaveCount(0)
})

test('chosen in "Appearance": silent in the editor, kept in the draft, undone, heard in the guest preview', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  await watchAudio(page)
  await page.addInitScript(() => {
    if (!localStorage.getItem('onboarding_state_v1')) localStorage.setItem('onboarding_state_v1', JSON.stringify({ selectedCategory: 'WEDDING', eventDetails: {} }))
  })
  await page.route('**/v1/api/**', (r) => r.fulfill(json({ success: true, data: null })))
  await page.goto('/mk/invitations/coastal-breeze?edit=true&new=1')
  const sidebar = page.locator('aside.edit-sidebar')
  await openSection(sidebar, 'look')
  const picker = sidebar.getByTestId('music-picker')
  await picker.locator('[data-track="canon-in-d"]').click()
  await expect(picker.locator('[data-track="canon-in-d"]')).toHaveAttribute('aria-pressed', 'true')
  expect(await songs(page)).toEqual([])
  await picker.locator('[data-listen="air"]').click()
  await expect.poll(() => songs(page)).toEqual([{ src: '/music/air.mp3', on: true }])
  await picker.locator('[data-listen="air"]').click()

  await expect.poll(() => page.evaluate(() => JSON.stringify(Object.values(localStorage)))).toContain('canon-in-d')
  await page.reload()
  await openSection(sidebar, 'look')
  await expect(picker.locator('[data-track="canon-in-d"]')).toHaveAttribute('aria-pressed', 'true')
  await picker.locator('[data-track="none"]').click()
  await page.waitForTimeout(800)
  await page.locator('h1, h2').first().focus().catch(() => {})
  await page.keyboard.press('Control+z')
  await expect(picker.locator('[data-track="canon-in-d"]')).toHaveAttribute('aria-pressed', 'true')

  await sidebar.getByTestId('preview-as-guest').click()
  await tapOpening(page)
  await expect.poll(() => songs(page)).toEqual([{ src: '/music/canon-in-d.mp3', on: true }])
})
