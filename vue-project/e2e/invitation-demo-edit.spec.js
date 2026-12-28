import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/**
 * FD-06a — a visitor without an account edits the invitation they are looking
 * at, and is told on the way out that it is only on this device.
 */

const json = (data) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(data) })
const DEMO = '/en/invitations/coastal-breeze'

test.use({ viewport: { width: 1400, height: 900 } })

async function stub(page) {
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route('**/v1/api/**', (r) => r.fulfill(json({ success: true, data: null })))
  await page.route('**/public/invitation-templates/**', (r) => r.fulfill(json([])))
}

async function editFromDemo(page) {
  await stub(page)
  await page.goto(DEMO)
  await page.getByTestId('demo-edit-cta').click({ timeout: 20000 })
  await expect(page).toHaveURL(/edit=true/)
  await toList(page)
}

/** The editor opens at the basics, with the design that was chosen; Back leads to the list. */
async function toList(page) {
  await expect(page.getByTestId('editor-chosen-design')).toContainText('Chosen design', { timeout: 20000 })
  await expect(page.locator('aside [data-info-field="brideName"]')).toBeFocused()
  await expect(page.locator('[data-step="event"]').first()).toHaveAttribute('data-status', 'incomplete')
  await page.getByTestId('section-back').click()
  await expect(page.locator('[data-section-trigger="agendaList"]').first()).toBeVisible()
}

/** A change of the person's own: the programme is switched off. */
async function change(page) {
  await page.locator('aside.edit-sidebar [role="switch"], aside.edit-sidebar input[type="checkbox"]').nth(2).click({ force: true })
  await expect.poll(() => page.evaluate(() => !!JSON.parse(localStorage.getItem('invitation_draft_v1') || '{}').fullPayload)).toBe(true)
}

const hasDraft = (page) => page.evaluate(() => !!JSON.parse(localStorage.getItem('invitation_draft_v1') || '{}').fullPayload)

test('from the demo into the editor; Back asks; "Keep editing" stays, "Leave" keeps the draft', async ({ page }) => {
  await editFromDemo(page)
  await change(page)
  await page.goBack()
  await expect(page.getByTestId('unsaved-dialog')).toHaveAttribute('data-kind', 'guest')
  await page.getByTestId('unsaved-stay').click()
  await expect(page).toHaveURL(/edit=true/)
  await page.goBack()
  await page.getByTestId('unsaved-leave').click()
  await expect(page.getByTestId('demo-edit-cta')).toBeVisible({ timeout: 20000 })
  await expect(page).not.toHaveURL(/edit=true/)
  expect(await hasDraft(page)).toBe(true)
})

test('"Create an account" from the question goes to sign-up with the draft', async ({ page }) => {
  await editFromDemo(page)
  await change(page)
  await page.goBack()
  await page.getByTestId('unsaved-signup').click()
  await expect(page).toHaveURL(/\/auth\/signup/)
  expect(await hasDraft(page)).toBe(true)
})

test('Back with nothing changed asks nothing', async ({ page }) => {
  await editFromDemo(page)
  await page.goBack()
  await expect(page.getByTestId('demo-edit-cta')).toBeVisible({ timeout: 20000 })
  await expect(page.getByTestId('unsaved-dialog')).toHaveCount(0)
})

test('"Save to account" with the design\'s example names opens Info first; a second press goes on', async ({ page }) => {
  await editFromDemo(page)
  const done = page.locator('aside.edit-sidebar').getByRole('button', { name: 'Save to account', exact: true })
  await done.click()
  await expect(page.locator('.info-panel')).toBeVisible()
  await expect(page.getByText(/still the design's example/).first()).toBeVisible()
  await expect(page.getByTestId('unsaved-dialog')).toHaveCount(0)
  await done.click()
  await expect(page.getByRole('dialog').getByText('Save your invitation')).toBeVisible()
})

test('not offered to a vendor, nor in the small preview or on a real invitation', async ({ page }) => {
  await stub(page)
  for (const query of ['?preview=1&embed=1', '?eventId=11111111-1111-4111-8111-111111111111']) {
    await page.goto(DEMO + query)
    await expect(page.locator('.unified-invitation')).toHaveCount(1, { timeout: 20000 })
    await expect(page.getByTestId('demo-edit-cta')).toHaveCount(0)
  }
  await signIn(page, { userId: 'u-1', eventId: '', lang: 'en', roles: ['VENDOR'] })
  await page.goto(DEMO)
  await expect(page.locator('.unified-invitation')).toHaveCount(1, { timeout: 20000 })
  await expect(page.getByTestId('demo-edit-cta')).toHaveCount(0)
})

test('offered to somebody signed in too, as a new invitation', async ({ page }) => {
  await stub(page)
  await signIn(page, { userId: 'u-1', eventId: 'e-1', lang: 'en', roles: ['USER'] })
  await page.goto(DEMO)
  await page.getByTestId('demo-edit-cta').click({ timeout: 20000 })
  await expect(page).toHaveURL(/edit=true&new=1/)
  await toList(page)
})

test('the bar is above the opening, and Back returns to the designs as they were left', async ({ page }) => {
  await stub(page)
  await page.route('**/invitation-templates**', (r) => r.fulfill(json([
    { id: 't-1', name: 'Coastal Breeze', path: 'invitations/coastal-breeze', eventCategory: 'WEDDING' },
  ])))
  await page.goto('/en/designs/wedding')
  await page.locator('a[href*="/invitations/coastal-breeze"]').first().click({ timeout: 20000 })
  const bar = await page.getByTestId('demo-bar').boundingBox()
  const opening = await page.locator('[data-testid="entry-intro"]').boundingBox()
  expect(bar.height).toBeGreaterThanOrEqual(56)
  expect(opening.y).toBeGreaterThanOrEqual(bar.y + bar.height)
  expect(opening.y + opening.height).toBeLessThanOrEqual(900)
  await page.getByTestId('demo-back').click()
  await expect(page).toHaveURL(/\/en\/designs\/wedding/)
  // Opened by its address: to the designs of its kind.
  await page.goto('/en/invitations/bday-vinyl')
  await expect(page.getByTestId('demo-back')).toHaveAttribute('href', '/en/designs/birthday', { timeout: 20000 })
})

test('another invitation already begun: nothing is replaced before the answer', async ({ page }) => {
  await editFromDemo(page)
  await page.locator('[data-section-trigger="info"]').click()
  await page.locator('aside [data-info-field="brideName"]').fill('Ема')
  await expect.poll(() => hasDraft(page)).toBe(true)
  await page.goto('/en/invitations/kids-space')
  await page.getByTestId('demo-edit-cta').click({ timeout: 20000 })
  await expect(page.getByTestId('draft-summary')).toContainText('Ема')
  await expect(page.getByTestId('draft-effect')).toContainText('deleted')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('draft-in-the-way')).toHaveCount(0)
  expect(await hasDraft(page)).toBe(true)
  await page.getByTestId('demo-edit-cta').click()
  await page.getByTestId('draft-resume').click()
  await expect(page).toHaveURL(/coastal-breeze\?edit=true&new=1/)
  await expect(page.locator('.hero-names, .couple-names').first()).toContainText('Ема', { timeout: 20000 })
})

test('from a card of the catalogue straight into the editor, for its kind of event', async ({ page }) => {
  await stub(page)
  await page.route('**/invitation-templates**', (r) => r.fulfill(json([
    { id: 't-1', name: 'Vinyl', path: 'invitations/bday-vinyl', eventCategory: 'BIRTHDAY' },
  ])))
  await page.goto('/en/designs')
  await page.getByTestId('take-design').click({ timeout: 20000 })
  await expect(page).toHaveURL(/\/en\/invitations\/bday-vinyl\?edit=true&new=1/)
  await expect(page.locator('aside.edit-sidebar')).toBeVisible({ timeout: 20000 })
  const chosen = await page.evaluate(() => Object.values(localStorage).find((v) => v.includes('selectedCategory')))
  expect(JSON.parse(chosen)).toMatchObject({ selectedCategory: 'BIRTHDAY', selectedTypeCode: 'BIRTHDAY_ADULT' })
})
