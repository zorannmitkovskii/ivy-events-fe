import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'
import { openingIn } from './support/opening.js'

/**
 * The creation flow's fixes of 2026-12-21: no demo address under the couple's
 * own venue, no account before making an invitation, a "Publish" step after
 * saving, a phone editor that opens on the invitation, and a cookie banner
 * that never covers the page's main button.
 */
const USER = '33333333-3333-3333-3333-333333333333'
const CREATED = '66666666-6666-6666-6666-666666666666'
const DEMO_PLACES = /Malibu|Versailles|Isfahan|Paris, France|New York/

const json = (route, body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })

async function stubApi(page, { severalCategories = false } = {}) {
  await page.route('**/public/invitation-templates/category/**', (route) => json(route, [
    { id: 't-coastal', name: 'Coastal Breeze', path: 'invitations/coastal-breeze', active: true },
  ]))
  await page.route('**/public/packages/category/**', (route) => json(route, [{ id: 'p', packageType: 'INV_BASIC', price: 1990, currency: 'MKD' }]))
  const cards = [{ category: 'WEDDING', order: 1, available: true, featured: true, tint: 'sage', sample: { en: 'Ana', mk: 'Ана' }, types: ['WEDDING'] }]
  if (severalCategories) cards.push({ category: 'BIRTHDAY', order: 2, available: true, tint: 'rose', sample: { en: 'Mia', mk: 'Миа' }, types: ['BIRTHDAY_ADULT', 'BIRTHDAY_CHILD'] })
  await page.route('**/v1/api/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace('/v1/api', '')
    const event = { id: CREATED, name: 'Ана & Марко', status: 'DRAFT', categoryType: 'WEDDING', invitation: { invitationName: 'invitations/coastal-breeze' } }
    if (path === '/public/event-categories') return json(route, { success: true, data: cards })
    if (path === '/events/full') return json(route, { success: true, data: { event: { id: CREATED }, eventDetails: [], agendas: [], ourStories: [] } })
    if (path === `/events/${CREATED}`) return json(route, event) // as the server sends it, not wrapped
    return json(route, { success: true, data: null })
  })
}

async function prepare(page, { cookies = true } = {}) {
  await page.addInitScript((answered) => {
    if (answered) localStorage.setItem('cookie_consent', 'rejected')
    if (!localStorage.getItem('onboarding_state_v1')) {
      localStorage.setItem('onboarding_state_v1', JSON.stringify({ selectedCategory: 'WEDDING' }))
    }
    // The dev-only tools sit on top of the page.
    addEventListener('DOMContentLoaded', () => {
      const s = document.createElement('style')
      s.textContent = '[class*="vue-devtools"]{display:none!important}'
      document.head.appendChild(s)
    })
  }, cookies)
}

async function toEditor(page) {
  await page.goto('/en/event-basics')
  await page.getByLabel("Bride's Name").fill('Ана')
  await page.getByLabel("Groom's Name").fill('Марко')
  await page.getByLabel('Date', { exact: true }).fill('2099-06-12')
  await page.getByLabel('Start time').fill('17:30')
  await page.getByLabel('Venue', { exact: true }).fill('Хотел Парк')
  await page.getByTestId('event-basics-continue').click()
  await page.getByTestId('invitation-card-use').first().click()
  await expect(page).toHaveURL(/coastal-breeze\?.*edit=true/)
}

for (const [name, viewport] of [['desktop', { width: 1440, height: 900 }], ['phone', { width: 390, height: 844 }]]) {
  test.describe(name, () => {
    test.use({ viewport })

    test('the cookie banner covers neither "Next" nor "Continue"', async ({ page }) => {
      await prepare(page, { cookies: false })
      await stubApi(page, { severalCategories: true })
      await page.goto('/en/event-category')
      await page.locator('button.cat').first().click()
      await expect(page.locator('.cookie-consent')).toBeVisible()
      // A real click fails when something else is on top.
      await page.locator('.sticky-footer .action-btn').click({ timeout: 5000 })
      await expect(page).toHaveURL(/event-basics/)
      await expect(page.locator('.cookie-consent')).toBeVisible()
      await page.getByTestId('event-basics-continue').click({ timeout: 5000 })
      await expect(page.locator('#basics-bride-err')).toBeVisible()
    })

    test('a field to fix is brought out from behind the header', async ({ page }) => {
      await prepare(page)
      await stubApi(page)
      await page.goto('/en/event-basics')
      const summary = page.getByTestId('creation-stepper-summary')
      await expect(summary).toHaveText('Basics · step 1 of 5')
      await page.getByTestId('event-basics-continue').click()
      await expect(page.locator('#basics-bride')).toBeFocused()
      await expect(summary).toContainText('Fill in or fix')
      // Its label too, once the header has grown by the list of what is missing.
      await expect.poll(() => page.evaluate(() =>
        document.querySelector('label[for="basics-bride"]').getBoundingClientRect().top -
        document.querySelector('.sticky-header').getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(0)
    })

    test('an address left empty stays empty in what is saved', async ({ page }) => {
      await prepare(page)
      await stubApi(page)
      await toEditor(page)
      await page.getByTestId('editor-save').first().click()
      await expect(page.getByTestId('invitation-auth-dialog')).toBeVisible()
      const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('invitation_draft_v1')))
      expect(stored.fullPayload.location).toMatchObject({ name: 'Хотел Парк', addressLine: '' })
      expect(JSON.stringify(stored)).not.toMatch(DEMO_PLACES)
    })
  })
}

test.describe('phone editor', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('opens on the invitation with its buttons; the envelope is in the guest preview', async ({ page }) => {
    await prepare(page, { cookies: false })
    await stubApi(page)
    await toEditor(page)
    await expect(page.getByTestId('entry-intro')).toHaveCount(0)
    await page.getByTestId('mobile-customize').click({ timeout: 5000 })
    await page.locator('.mobile-sheet__close').click()
    await page.getByTestId('preview-as-guest').click()
    await expect(openingIn(page).locator('#skip')).toBeVisible()
    await page.getByTestId('preview-back-to-editor').click()
    await expect(page.getByTestId('mobile-customize')).toBeVisible()
  })
})

test('"Make an invitation" starts one without an account', async ({ page }) => {
  await prepare(page)
  await stubApi(page)
  await page.goto('/mk/designs')
  await page.getByRole('main').getByRole('link', { name: 'Направи покана' }).first().click()
  // One category is open, so there is none to choose; Back leads back here.
  await expect(page).toHaveURL(/\/mk\/event-basics/)
  await page.goBack()
  await expect(page).toHaveURL(/\/mk\/designs/)
})

test('Back from the editor: the designs can be scrolled', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 500 })
  await prepare(page)
  await stubApi(page)
  await toEditor(page)
  await expect(openingIn(page).locator('#skip')).toBeVisible()
  await page.goBack()
  await page.getByTestId('invitation-card').first().hover()
  await page.mouse.wheel(0, 300)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100)
})

test('saving a new invitation leads to publishing, and so does the overview while it is a draft', async ({ page }) => {
  await prepare(page)
  await signIn(page, { sub: USER, eventId: '' })
  await stubApi(page)
  await toEditor(page)
  await page.getByTestId('editor-save').first().click()
  await expect(page).toHaveURL(/\/dashboard\/events\/invitation-saved/)
  await expect(page.getByRole('heading', { name: 'Your invitation is saved' })).toBeVisible()
  await expect(page.getByTestId('publish-price')).toContainText('1,990')
  await page.screenshot({ path: 'test-results/saved.png' })
  await page.getByTestId('saved-later').click()
  await expect(page).toHaveURL(/\/dashboard\/events\/overview/)
  await expect(page.getByTestId('invitation-saved')).toHaveCount(0)
  await expect(page.getByTestId('publish-callout')).toBeVisible()
  await page.getByTestId('publish-cta').click()
  await expect(page).toHaveURL(/\/dashboard\/events\/packages/)
})
