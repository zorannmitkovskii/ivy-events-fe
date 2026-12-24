import { test, expect } from '@playwright/test'

/** TD-07 §5 — "Build your own" is not offered for a new invitation; a draft begun with it still opens. */

const json = (data) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(data) })
const STATE = { selectedCategory: 'WEDDING', selectedTypeCode: 'WEDDING', eventDetails: { brideName: 'Ana', groomName: 'Marko' } }

async function open(page, path, state = STATE) {
  await page.addInitScript((saved) => {
    localStorage.setItem('cookie_consent', 'rejected')
    localStorage.setItem('lang', 'en')
    localStorage.setItem('onboarding_state_v1', JSON.stringify(saved))
  }, state)
  await page.route('**/v1/api/**', (r) => r.fulfill(json({ success: true, data: null })))
  await page.route('**/public/invitation-templates/category/**', (r) =>
    r.fulfill(json([{ id: 't1', name: 'Persian Wedding', path: 'invitations/persian-wedding', active: true }])))
  await page.goto(path)
}

test('the choice of designs has no "Build Your Own"', async ({ page }) => {
  await open(page, '/en/event-invitations')
  await expect(page.getByTestId('invitation-card-use')).toHaveCount(1)
  await expect(page.locator('.action-card')).toHaveCount(0)
  await expect(page.getByText('Build Your Own')).toHaveCount(0)
})

for (const path of ['/en/invitation-builder', '/en/invitations/my-wedding?edit=true&new=1']) {
  test(`${path} leads to the choice of designs`, async ({ page }) => {
    await open(page, path)
    await expect(page).toHaveURL(/\/en\/event-invitations/)
    await expect(page.getByTestId('invitation-card-use')).toHaveCount(1)
  })
}

test('a draft begun with it opens in the editor', async ({ page }) => {
  await open(page, '/en/invitations/my-wedding?edit=true&new=1', { ...STATE, invitationPath: 'invitations/my-wedding' })
  await expect(page.locator('[data-section-trigger="look"]').first()).toBeVisible()
  await expect(page).toHaveURL(/invitations\/my-wedding/)
})

test('an event that has one opens in the editor', async ({ page }) => {
  await open(page, '/en/invitations/my-wedding?edit=true&eventId=11111111-1111-4111-8111-111111111111')
  await expect(page.locator('.unified-invitation')).toHaveCount(1)
  await expect(page).toHaveURL(/invitations\/my-wedding/)
})
