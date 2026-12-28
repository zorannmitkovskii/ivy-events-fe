import { test, expect } from '@playwright/test'

/**
 * TD-06 — the editor without modes (INV-103's quick start / advanced removed).
 *
 * Every control is in the one list of sections; moving between them keeps
 * what was typed and the styles chosen, on the desktop and on a phone. "Done"
 * replaces "Save"; a new programme entry saves without a Save button and an
 * empty one goes again; the invitation's own language is a field in Info; a
 * ready-made design's look comes back after a reload (О1).
 */

async function stubApi(page) {
  await page.route('**/public/invitation-templates/category/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([{ id: 't-coastal', name: 'Coastal Breeze', path: 'invitations/coastal-breeze', active: true }]),
    }))
  await page.route('**/v1/api/**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: null }) }))
}

async function asGuestInEditor(page) {
  await page.addInitScript(() => {
    localStorage.setItem('cookie_consent', 'rejected')
    localStorage.setItem('lang', 'en')
    localStorage.setItem('onboarding_state_v1', JSON.stringify({
      selectedCategory: 'WEDDING', invitationName: 't-coastal', invitationPath: 'invitations/coastal-breeze',
      eventDetails: { brideName: 'Ана', groomName: 'Марко', date: '2099-06-12', time: '17:30', timezone: 'Europe/Skopje', location: { name: 'Охрид', address: '' } },
    }))
  })
  await stubApi(page)
  await page.goto('/en/invitations/coastal-breeze?new=1&edit=true')
}

const rootStyle = (page) => page.locator('.unified-invitation').getAttribute('style')
const draftOf = async (page) => JSON.parse(await page.evaluate(() => localStorage.getItem('invitation_draft_v1')))

test.describe('desktop', () => {
  test.use({ viewport: { width: 1400, height: 900 } })

  test('no mode; moving between sections keeps text and styles; the look survives a reload (О1)', async ({ page }) => {
    await asGuestInEditor(page)
    const sidebar = page.locator('aside.edit-sidebar')
    await expect(sidebar.getByTestId('editor-mode')).toHaveCount(0)

    // Info → the preview.
    await sidebar.locator('[data-section-trigger="info"]').click()
    const bride = sidebar.locator('[data-info-field="brideName"]')
    await bride.fill('Ема')
    await expect(page.locator('.hero-names, .couple-names').first()).toContainText('Ема')
    await sidebar.getByTestId('section-back').click()

    // Appearance: a palette.
    await sidebar.locator('[data-section-trigger="look"]').click()
    const before = await rootStyle(page)
    const card = sidebar.locator('.palette-card').nth(2)
    await expect(card).not.toHaveClass(/palette-card--active/)
    await card.click()
    await expect(card).toHaveClass(/palette-card--active/)
    const styled = await rootStyle(page)
    expect(styled).not.toBe(before)
    await sidebar.getByTestId('section-back').click()

    // Back to Info: the name stayed, the palette too.
    await sidebar.locator('[data-section-trigger="info"]').click()
    await expect(bride).toHaveValue('Ема')
    expect(await rootStyle(page)).toBe(styled)

    // A ready-made design: the chosen look is there after a reload.
    await expect.poll(async () => (await draftOf(page))?.theme?.palette).toBeTruthy()
    await page.reload()
    await expect(page.locator('aside.edit-sidebar [data-section-trigger="look"]')).toBeVisible()
    expect(await rootStyle(page)).toBe(styled)
    expect(await page.evaluate(() => localStorage.getItem('invitation_editor_mode_v1'))).toBe(null)
  })

  test('"Done" in place of Save, with the save status always beside it', async ({ page }) => {
    await asGuestInEditor(page)
    const sidebar = page.locator('aside.edit-sidebar')
    const done = sidebar.getByTestId('editor-save')
    await expect(done).toHaveText('Save to account')
    await expect(done).toBeEnabled()
    await expect(sidebar.locator('.edit-sidebar__status')).toBeVisible()
    await expect(sidebar.getByRole('button', { name: 'Save', exact: true })).toHaveCount(0)
    // A guest without an account: Done asks to sign in, as Save did.
    await done.click()
    await expect(page.getByRole('dialog')).toBeVisible()
  })

  test('a new programme entry: no Save button, kept after Back; an empty one goes again', async ({ page }) => {
    await asGuestInEditor(page)
    const sidebar = page.locator('aside.edit-sidebar')
    await sidebar.locator('[data-section-trigger="agendaList"]').click()
    const section = sidebar.locator('[data-open-section="agendaList"]')
    await expect(section.getByTestId('agenda-private-note')).toBeVisible()
    const count = async () => (await draftOf(page))?.agenda?.length ?? 0
    const start = await count()

    // Added and left without typing: deleted again.
    await section.getByRole('button', { name: /add/i }).first().click()
    await expect(section.locator('.ivy-modal__back')).toBeVisible()
    await expect(section.getByRole('button', { name: /^(Save|Create)$/ })).toHaveCount(0)
    await expect.poll(count).toBe(start + 1)
    await section.locator('.ivy-modal__back').click()
    await expect.poll(count).toBe(start)

    // Added and changed: it stays, with the change.
    await section.getByRole('button', { name: /add/i }).first().click()
    const hours = section.locator('.time-selects select').first()
    await hours.selectOption({ index: 5 })
    await section.locator('.ivy-modal__back').click()
    await expect.poll(count).toBe(start + 1)
  })

  test('the invitation\'s language is a field in Info', async ({ page }) => {
    await asGuestInEditor(page)
    const sidebar = page.locator('aside.edit-sidebar')
    await sidebar.locator('[data-section-trigger="info"]').click()
    const lang = sidebar.getByTestId('invitation-lang')
    await expect(lang).toHaveValue('en')
    await expect(lang.locator('option')).toHaveText(['Macedonian', 'Albanian', 'English'])
    await lang.selectOption('sq')
    await expect(lang).toHaveValue('sq')
  })
})

test.describe('desktop, entry overlay', () => {
  test.use({ viewport: { width: 1400, height: 900 } })

  test('"Edit entry" opens the opening animation section', async ({ page }) => {
    await asGuestInEditor(page)
    const sidebar = page.locator('aside.edit-sidebar')
    // The editor starts on the list, not on the animation.
    await expect(sidebar.locator('[data-section-trigger="info"]')).toBeVisible()
    await page.getByRole('button', { name: 'Edit opening animation' }).click()
    await expect(sidebar.locator('[data-open-section="entry"]')).toBeVisible()
  })
})

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('the list in the sheet; sections open in it; styles stay after going back', async ({ page }) => {
    await asGuestInEditor(page)
    await page.getByRole('button', { name: 'Edit', exact: true }).click()
    const sheet = page.locator('.mobile-sheet')
    await expect(sheet.getByTestId('editor-mode')).toHaveCount(0)

    // RSVP opens with its form, in the sheet.
    await sheet.locator('[data-section-trigger="rsvp"]').click()
    await expect(sheet.locator('[data-rsvp-field="deadline"]')).toBeVisible()
    await sheet.getByTestId('section-back').click()
    await expect(sheet.locator('[data-rsvp-field="deadline"]')).toHaveCount(0)

    // Appearance: colours inside the sheet.
    await sheet.locator('[data-section-trigger="look"]').click()
    const panel = sheet.getByTestId('mobile-sheet-panel')
    const card = panel.locator('.palette-card').nth(2)
    await expect(card).not.toHaveClass(/palette-card--active/)
    await card.click()
    await expect(card).toHaveClass(/palette-card--active/)
    const styled = await rootStyle(page)
    await sheet.getByTestId('section-back').click()
    expect(await rootStyle(page)).toBe(styled)

    // Done and the save status are on the phone too.
    await expect(sheet.getByTestId('sheet-done')).toHaveText(/Save to account/)
    await expect(sheet.locator('.mobile-sheet__status')).toBeVisible()

    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(scrollWidth).toBeLessThanOrEqual(390)
  })
})
