import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/**
 * Editing and removing a guest from the guest list (QA 19.12.2026).
 *
 * <p>On production a phone number, a dietary choice and a rename were lost on
 * every save, and one click on "Избриши" deleted a guest outright.
 */

const USER_ID = '11111111-1111-1111-1111-111111111111'
const EVENT_ID = '8924484d-ff82-43f2-b8e2-405813312db9'
const GUEST_ID = 'edea947b-45d1-4cf3-b1a3-663a5d5fdee5'

const GUEST = {
  id: GUEST_ID, eventId: EVENT_ID, name: 'Ана', email: null, phoneNumber: '070111222',
  note: null, tableNumber: null, inviteStatus: 'PENDING', isChild: false,
  dietaryPreferences: { name: 'OTHER', description: 'без лук' },
}

async function openGuests(page, { putStatus = 200 } = {}) {
  const sent = { put: null, deleted: false }
  await page.route('**/v1/api/**', (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    const ok = (data) => route.fulfill({
      status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, message: null, data }),
    })
    if (request.method() === 'PUT' && path.endsWith(`/guests/${GUEST_ID}`)) {
      sent.put = JSON.parse(request.postData())
      if (putStatus !== 200) {
        return route.fulfill({
          status: putStatus, contentType: 'application/json',
          body: JSON.stringify({ success: false, message: 'Е-поштата не е валидна', data: null }),
        })
      }
      return ok(GUEST)
    }
    if (request.method() === 'DELETE' && path.endsWith(`/guests/${GUEST_ID}`)) {
      sent.deleted = true
      return ok(null)
    }
    if (path.endsWith('/v1/api/guests')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([GUEST]) })
    if (path.endsWith('/events/workspace') || path.endsWith('/event-tables')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    }
    return ok(null)
  })
  await signIn(page, { userId: USER_ID, eventId: EVENT_ID, roles: ['USER'] })
  await page.goto('/mk/dashboard/events/guests')
  return sent
}

test('the edit form shows what was saved and sends what the server reads', async ({ page }) => {
  const sent = await openGuests(page)

  const row = page.locator('tbody tr', { hasText: 'Ана' }).first()
  await expect(row).toContainText('Друго — без лук')
  await row.getByRole('button', { name: 'Измени' }).click()

  const dialog = page.getByRole('dialog', { name: /гостин/i })
  // The text fields: the form now starts with the person / household choice,
  // two radio inputs that are not what this test is about.
  const fields = dialog.locator('input.input')
  await expect(fields.nth(1)).toHaveValue('070111222')
  await fields.first().fill('Ана Петрова')
  await dialog.getByRole('button', { name: 'Зачувај' }).click()

  await expect.poll(() => sent.put).not.toBeNull()
  expect(sent.put).toMatchObject({
    names: ['Ана Петрова'],
    phoneNumber: '070111222',
    dieatary: { name: 'OTHER', description: 'без лук' },
  })
})

test('a refused save keeps the form open with the reason', async ({ page }) => {
  await openGuests(page, { putStatus: 400 })

  await page.locator('tbody tr', { hasText: 'Ана' }).first().getByRole('button', { name: 'Измени' }).click()
  const dialog = page.getByRole('dialog', { name: /гостин/i })
  await dialog.getByRole('button', { name: 'Зачувај' }).click()

  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('alert')).toBeVisible()
})

test('an invalid email is named before anything is sent', async ({ page }) => {
  const sent = await openGuests(page)

  await page.locator('tbody tr', { hasText: 'Ана' }).first().getByRole('button', { name: 'Измени' }).click()
  const dialog = page.getByRole('dialog', { name: /гостин/i })
  await dialog.locator('input[type="email"]').fill('ana@')
  await dialog.getByRole('button', { name: 'Зачувај' }).click()

  await expect(dialog.getByRole('alert')).toHaveText('Внесете валидна е-пошта.')
  expect(sent.put).toBeNull()
})

test('removing a guest asks first, and cancelling keeps them', async ({ page }) => {
  const sent = await openGuests(page)
  const row = page.locator('tbody tr', { hasText: 'Ана' }).first()

  // The application's own question (AppConfirm), not the browser's box.
  const question = page.getByTestId('confirm-text')
  await row.getByRole('button', { name: 'Избриши' }).click()
  await expect(question).toContainText('Ана')
  await page.getByTestId('confirm-cancel').click()
  await expect(question).toHaveCount(0)
  await page.waitForTimeout(300)
  expect(sent.deleted).toBe(false)
  await expect(row).toBeVisible()

  await row.getByRole('button', { name: 'Избриши' }).click()
  await expect(question).toContainText('Ана')
  await page.getByTestId('confirm-ok').click()
  await expect.poll(() => sent.deleted).toBe(true)
})
