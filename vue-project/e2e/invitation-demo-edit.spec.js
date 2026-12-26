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
  await expect(page.locator('[data-section-trigger="agendaList"]').first()).toBeVisible({ timeout: 20000 })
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

test('"Done" with the design\'s example names opens Info first; a second "Done" goes on', async ({ page }) => {
  await editFromDemo(page)
  const done = page.locator('aside.edit-sidebar').getByRole('button', { name: 'Done', exact: true })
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
  await expect(page.locator('[data-section-trigger="agendaList"]').first()).toBeVisible({ timeout: 20000 })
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
