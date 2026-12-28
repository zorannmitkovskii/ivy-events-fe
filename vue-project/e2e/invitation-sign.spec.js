import { test, expect } from '@playwright/test'
import { openSection } from './support/editor.js'

/** TD-18 §6 — the couple's sign: chosen in "Appearance", on the opening and on the invitation. */

const ID = '11111111-1111-4111-8111-111111111111'
const json = (data) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(data) })
const page1 = (page) => page.locator('[data-testid="animated-invitation"] iframe').first().contentFrame()

async function guest(page, { design, theme, intro }) {
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route('**/v1/api/**', (r) => r.fulfill(json(null)))
  await page.route('**/public/**', (r) => r.fulfill(json(null)))
  await page.route('**/public/invitation-page/**', (r) => r.fulfill(json({
    event: { id: ID, status: 'ACTIVE', date: '2099-06-24', startDate: '2099-06-24T16:00:00+02:00', timezone: 'Europe/Skopje', coupleNames: { bride: 'Елена', groom: 'Игор' } },
    invitationName: design, entry: { type: 'intro', design: intro }, theme,
  })))
  await page.goto(`/mk/invitations/${design}?eventId=${ID}`)
}

test('chosen in "Appearance" with their own letters: drawn on the invitation, kept in the draft, undone', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  await page.addInitScript(() => {
    localStorage.setItem('cookie_consent', 'rejected')
    if (!localStorage.getItem('onboarding_state_v1')) localStorage.setItem('onboarding_state_v1', JSON.stringify({ selectedCategory: 'WEDDING', eventDetails: {} }))
  })
  await page.route('**/v1/api/**', (r) => r.fulfill(json({ success: true, data: null })))
  await page.goto('/mk/invitations/kintsugi?edit=true&new=1')
  const sidebar = page.locator('aside.edit-sidebar')
  await openSection(sidebar, 'look')
  const picker = sidebar.getByTestId('sign-picker')
  await expect(picker.locator('[data-sign="none"]')).toHaveAttribute('aria-pressed', 'true')
  await expect(picker.locator('svg')).toHaveCount(6)
  await expect(page1(page).locator('#mono span').first()).toBeAttached()

  await picker.locator('[data-sign="wreath"]').click()
  await expect(page1(page).locator('#mono svg.znak')).toHaveCount(1)
  const letters = await picker.locator('[data-sign="wreath"] svg text').allTextContents()
  expect(await page1(page).locator('#mono svg.znak text').allTextContents()).toEqual(letters)

  await expect.poll(() => page.evaluate(() => JSON.stringify(Object.values(localStorage)))).toContain('wreath')
  await page.reload()
  await openSection(sidebar, 'look')
  await expect(picker.locator('[data-sign="wreath"]')).toHaveAttribute('aria-pressed', 'true')
  await picker.locator('[data-sign="none"]').click()
  await expect(page1(page).locator('#mono svg.znak')).toHaveCount(0)
  await page.waitForTimeout(800)
  await page.locator('h1, h2').first().focus().catch(() => {})
  await page.keyboard.press('Control+z')
  await expect(picker.locator('[data-sign="wreath"]')).toHaveAttribute('aria-pressed', 'true')
  await expect(page1(page).locator('#mono svg.znak')).toHaveCount(1)
})

test('a design without a place for it does not offer it', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.goto('/mk/invitations/ohrid?edit=true&new=1')
  const sidebar = page.locator('aside.edit-sidebar')
  await openSection(sidebar, 'look')
  await expect(sidebar.getByTestId('music-picker')).toBeVisible()
  await expect(sidebar.getByTestId('sign-picker')).toHaveCount(0)
})

test('a guest sees it on the closed opening and on the invitation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await guest(page, { design: 'porcelain-relief', intro: 'pr-porcelain-relief', theme: { sign: 'oval' } })
  const intro = page.getByTestId('animated-intro').locator('iframe').contentFrame()
  await expect(intro.locator('#ini svg.znak text')).toHaveText(['Е', 'И'])
  await expect(page1(page).locator('[data-ini] svg.znak')).toHaveCount(2)
})

test('no choice, or a design without a place: nothing is downloaded and nothing changes', async ({ page }) => {
  const asked = []
  page.on('request', (r) => { if (/znak/.test(r.url())) asked.push(r.url()) })
  await guest(page, { design: 'kintsugi', intro: 'w2-kintsugi', theme: { sign: 'circle' } })
  await expect(page1(page).locator('#mono svg.znak text')).toHaveText(['Е', 'И'])
  expect(asked.length).toBeGreaterThan(0)

  for (const [design, intro, theme] of [['kintsugi', 'w2-kintsugi', { sign: null }], ['kintsugi', 'w2-kintsugi', { sign: 'star' }], ['ohrid', 'waves', { sign: 'circle' }]]) {
    asked.length = 0
    await page.goto('about:blank')
    await page.unrouteAll()
    await guest(page, { design, intro, theme })
    await expect(page1(page).locator('[data-made-by]')).toBeAttached({ timeout: 15000 })
    await expect(page1(page).locator('svg.znak')).toHaveCount(0)
    expect(asked).toEqual([])
  }
})
