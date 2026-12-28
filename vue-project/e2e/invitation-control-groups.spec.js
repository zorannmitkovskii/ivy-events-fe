import { test, expect } from '@playwright/test'

/**
 * TD-06 §3 — one list of sections (replaces INV-501's tabs and groups).
 *
 * The same list on the desktop and on a phone: Info, the invitation's
 * sections in the order guests read them, then "Appearance" (colours, fonts,
 * the opening animation and "Change design"). Only what the design shows is
 * listed. A section opens in place of the list, with "Back".
 */

const DRAFT = {
  eventDetails: [], agenda: [], ourStory: [],
  theme: {
    info: { brideName: 'Ана', groomName: 'Марко', weddingDateTime: '2099-06-12T17:30:00', eventTimezone: 'Europe/Skopje', venue: 'Охрид', location: '' },
    rsvpConfig: { deadline: '', maxGuests: 3, showDietary: false, borderRadius: '8px' },
  },
}

async function stubApi(page) {
  await page.route('**/v1/api/**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: null }) }))
  await page.route('**/public/invitation-templates/category/**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }))
}

async function asGuestInEditor(page, lang = 'en') {
  await page.addInitScript(({ draft, lang }) => {
    if (sessionStorage.getItem('seeded')) return
    sessionStorage.setItem('seeded', '1')
    localStorage.setItem('cookie_consent', 'rejected')
    localStorage.setItem('lang', lang)
    localStorage.setItem('onboarding_state_v1', JSON.stringify({
      selectedCategory: 'WEDDING', invitationName: 't-coastal', invitationPath: 'invitations/coastal-breeze',
      eventDetails: { brideName: 'Ана', groomName: 'Марко', date: '2099-06-12', time: '17:30', timezone: 'Europe/Skopje', location: { name: 'Охрид', address: '' } },
    }))
    localStorage.setItem('invitation_draft_v1', JSON.stringify({ ...draft, updatedAt: new Date().toISOString() }))
  }, { draft: DRAFT, lang })
  await stubApi(page)
  await page.goto(`/${lang}/invitations/coastal-breeze?new=1&edit=true`)
}

const rowsOf = (root) => root.locator('[data-section-trigger]').evaluateAll((els) =>
  els.map((e) => e.querySelector('.section-list__label').textContent.trim()))

test.describe('desktop', () => {
  test.use({ viewport: { width: 1400, height: 900 } })

  test('one list, in the invitation\'s order; a working invitation from it', async ({ page }) => {
    await asGuestInEditor(page)
    const sidebar = page.locator('aside.edit-sidebar')
    await expect(sidebar.locator('[role="tablist"]')).toHaveCount(0)
    await expect(sidebar.getByTestId('editor-mode')).toHaveCount(0)
    await expect(sidebar.locator('[data-section-trigger="info"]')).toBeVisible()
    expect(await rowsOf(sidebar)).toEqual([
      'Basics', 'Cover photo', 'Opening animation', 'Event details', 'Programme', 'Our story', 'RSVP', 'Appearance',
    ])

    // Info.
    await sidebar.locator('[data-section-trigger="info"]').click()
    await sidebar.locator('[data-info-field="brideName"]').fill('Ема')
    await sidebar.getByTestId('section-back').click()

    // RSVP deadline.
    await sidebar.locator('[data-section-trigger="rsvp"]').click()
    const deadline = sidebar.locator('[data-rsvp-field="deadline"] input[type="text"]')
    await deadline.fill('20/05/2099')
    await deadline.blur()
    await expect(page.locator('#rsvp-section .rsvp-subtitle')).toHaveText('Please respond by May 20, 2099')
    // No Save in the section: it saves by itself.
    await expect(sidebar.locator('[data-open-section="rsvp"]').getByRole('button', { name: 'Save' })).toHaveCount(0)

    await expect.poll(async () => {
      const draft = JSON.parse(await page.evaluate(() => localStorage.getItem('invitation_draft_v1')))
      return [draft?.theme?.info?.brideName, draft?.theme?.rsvpConfig?.deadline]
    }).toEqual(['Ема', '2099-05-20'])

    // Preview as guest, and back.
    await page.getByTestId('preview-as-guest').click()
    await expect(page).toHaveURL(/preview=1/)
    await expect(page.locator('.hero-names, .couple-names').first()).toContainText('Ема')
    await page.getByTestId('preview-back-to-editor').click()
    await expect(page).toHaveURL(/edit=true/)
    // Back where it was: the RSVP section still open.
    await expect(page.locator('aside.edit-sidebar [data-open-section="rsvp"]')).toBeVisible()
  })

  test('"Appearance" holds Change design, colours, fonts and the way to the opening animation', async ({ page }) => {
    await asGuestInEditor(page)
    const sidebar = page.locator('aside.edit-sidebar')
    await sidebar.locator('[data-section-trigger="look"]').click()
    const look = sidebar.locator('[data-open-section="look"]')
    await expect(look.getByTestId('design-switch')).toBeVisible()
    await expect(look.locator('.palette-card').first()).toBeVisible()
    await expect(look.getByRole('heading', { name: 'Fonts' })).toBeVisible()
    // Not in Info any more.
    await sidebar.getByTestId('section-back').click()
    await sidebar.locator('[data-section-trigger="info"]').click()
    await expect(sidebar.getByTestId('design-switch')).toHaveCount(0)
    await sidebar.getByTestId('section-back').click()

    await sidebar.locator('[data-section-trigger="look"]').click()
    await look.getByTestId('look-open-entry').click()
    await expect(sidebar.locator('[data-open-section="entry"]')).toBeVisible()
  })
})

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('the sheet has the same list, labels and order; show/hide in words; Preview as guest is in it', async ({ page }) => {
    await asGuestInEditor(page, 'mk')
    await page.getByRole('button', { name: 'Уреди', exact: true }).click()
    const sheet = page.locator('.mobile-sheet')
    await expect(sheet.locator('[data-section-trigger="info"]')).toBeVisible()
    expect(await rowsOf(sheet)).toEqual([
      'Основни податоци', 'Насловна фотографија', 'Воведна анимација', 'Детали за настанот', 'Програма', 'Нашата приказна', 'Потврда на присуство', 'Изглед',
    ])

    const toggle = sheet.getByRole('switch', { name: 'Прикажи „Програма“ на поканата' })
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-checked', 'false')
    await expect(sheet.locator('[data-section-row="agendaList"]')).toContainText('Скриено')
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-checked', 'true')

    // A section opens in the sheet; "Назад" returns to the list.
    await sheet.locator('[data-section-trigger="look"]').click()
    await expect(sheet.locator('[data-open-section="look"] .palette-card').first()).toBeVisible()
    await sheet.getByTestId('section-back').click()
    await expect(sheet.locator('[data-section-trigger="look"]')).toBeVisible()

    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(scrollWidth).toBeLessThanOrEqual(390)

    await sheet.getByTestId('sheet-preview-as-guest').click()
    await expect(page).toHaveURL(/preview=1/)
    await expect(page.getByTestId('draft-preview-bar')).toBeVisible()
  })
})
