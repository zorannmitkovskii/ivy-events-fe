import { test, expect } from '@playwright/test'
import { tapOpening } from './support/opening.js'

/**
 * A guest downloads an invitation, not the site: only the texts the invitation
 * shows and its own design's colours. Here the whole language file never
 * arrives, so a text missing from vite/guestTexts.js is seen as a warning.
 */

const EVENT = '99999999-9999-9999-9999-999999999999'
const json = (body, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })
const PAGE = {
  event: { coupleNames: { bride: 'Елена', groom: 'Давид' }, eventCategory: 'WEDDING', startDate: Date.UTC(2099, 5, 12, 15, 30), timezone: 'Europe/Skopje' },
  agenda: [{ id: 'a1', title: 'Ceremony', type: 'CEREMONY', time: '16:00', location: 'Skopje' }, { id: 'a2', title: 'Dinner', type: 'RECEPTION', time: '18:00' }],
  ourStory: [{ id: 's1', title: 'First date', type: 'FIRST_DATE', description: 'Ohrid' }, { id: 's2', title: '', type: 'PROPOSAL' }],
  weddingDetails: [{ id: 'd1', type: 'CHURCH', title: '', time: '16:00', location: 'Skopje' }, { id: 'd2', type: 'RECEPTION', time: '18:00', location: 'Ohrid' }],
  ourStoryImages: [], collageImages: [],
}

async function guest(page, replyStatus = 200) {
  const seen = { missing: [], heavy: [], errors: [] }
  page.on('console', (m) => { if (/\[intlify\]/.test(m.text())) seen.missing.push(m.text()) })
  page.on('pageerror', (e) => seen.errors.push(e.message))
  page.on('request', (r) => {
    const url = decodeURIComponent(r.url())
    if (/virtual:design-looks|InvitationEditor\.vue|HomePage\.vue/.test(url)) seen.heavy.push(url)
  })
  await page.addInitScript(() => localStorage.setItem('cookie_consent_version', '0'))
  await page.route('**/v1/api/**', (route) => route.fulfill(json({ success: true, data: null })))
  await page.route('**/public/invitation-page/**', (route) => route.fulfill(json(PAGE)))
  await page.route('**/public/guests', (route) => route.fulfill(json(replyStatus === 200 ? { id: 'g-1' } : {}, replyStatus)))
  await page.route('**/src/i18n/locales/*.json*', (route) => route.abort())
  return seen
}
const nothingMissing = (seen) => {
  expect(seen.missing).toEqual([])
  expect(seen.errors).toEqual([])
  expect(seen.heavy).toEqual([])
}

test.use({ viewport: { width: 390, height: 844 } })

for (const lang of ['mk', 'sq', 'en']) {
  test(`an animated invitation has all its texts in ${lang}`, async ({ page }) => {
    const seen = await guest(page)
    await page.goto(`/${lang}/invitations/satin-bow?eventId=${EVENT}`)
    await expect(page.getByTestId('animated-invitation').locator('iframe').first().contentFrame().locator('body')).toContainText('Елена', { timeout: 20000 })
    nothingMissing(seen)
  })
}

for (const [design, lang] of [['coastal-breeze', 'mk'], ['elegant-chateau', 'sq'], ['modern-collage', 'en'], ['parisian-wedding', 'mk'], ['persian-wedding', 'sq'], ['editorial', 'en']]) {
  test(`${design} has all its texts in ${lang}, the reply form and its refusal included`, async ({ page }) => {
    const seen = await guest(page, 500)
    await page.goto(`/${lang}/invitations/${design}?eventId=${EVENT}`)
    await expect(page.locator('form.form')).toBeAttached({ timeout: 20000 })
    const form = page.locator('form.form')
    await expect(async () => {
      if (await page.getByTestId('entry-intro').count()) await tapOpening(page)
      await expect(form).toBeVisible({ timeout: 3000 })
    }).toPass({ timeout: 25000 })
    await form.scrollIntoViewIfNeeded()
    await form.locator('label.radio-card', { has: page.locator('input[value="accept"]') }).click()
    await form.locator('button.submit-btn').click()
    await form.locator('input.field-input[type="text"]').first().fill('Ана')
    await form.locator('button.submit-btn').click()
    await expect(form.locator('.submit-message--error')).toBeVisible()
    nothingMissing(seen)
  })
}

test('a design\'s demo has all its texts, its title too', async ({ page }) => {
  const seen = await guest(page)
  await page.goto('/mk/invitations/ohrid')
  await expect(page.getByTestId('animated-invitation')).toBeVisible({ timeout: 20000 })
  await expect(page).not.toHaveTitle(/^Ivy Events$/)
  nothingMissing(seen)
})

test('from the demo into the editor: the rest arrives, the colours of every design with it', async ({ page }) => {
  const seen = await guest(page)
  await page.unroute('**/src/i18n/locales/*.json*')
  await page.goto('/mk/invitations/ohrid')
  await expect(page.getByTestId('animated-invitation')).toBeVisible({ timeout: 20000 })
  expect(seen.heavy).toEqual([])
  await page.evaluate(() => {
    const router = document.querySelector('#app').__vue_app__.config.globalProperties.$router
    return router.push('/mk/invitations/ohrid?edit=true')
  })
  await expect(page.locator('.inv-layout--split, .mobile-sheet, .fab-wrap, [data-testid="save-status"]').first()).toBeAttached({ timeout: 20000 })
  expect(seen.heavy.some((u) => /virtual:design-looks/.test(u))).toBe(true)
  expect(seen.heavy.some((u) => /InvitationEditor/.test(u))).toBe(true)
  expect(seen.missing).toEqual([])
  expect(seen.errors).toEqual([])
})
