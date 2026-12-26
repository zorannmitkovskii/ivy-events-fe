import { test, expect } from '@playwright/test'

/**
 * Graduations are open for creating: from the category card, through a title
 * instead of a couple, to a graduation design in the editor and the draft
 * that Save would send.
 */

const CARD = (category, available, types) => ({
  category, available, featured: category === 'WEDDING', order: 1, tint: 'lav',
  sample: { mk: 'Ана дипломира', en: 'Ana graduates', sq: 'Ana diplomohet' }, types,
})

for (const viewport of [{ width: 1400, height: 900 }, { width: 390, height: 844 }]) {
  test(`a guest makes a graduation invitation (${viewport.width}px)`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.addInitScript(() => {
      localStorage.setItem('cookie_consent', 'rejected')
      localStorage.setItem('lang', 'en')
    })
    const json = (route, body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
    const asked = []
    await page.route('**/v1/api/**', (route) => json(route, { success: true, data: null }))
    await page.route('**/public/event-categories', (route) => json(route, { success: true, data: [
      CARD('WEDDING', true, ['WEDDING']), CARD('GRADUATION', true, ['GRADUATION']), CARD('PROM', false, ['PROM']),
    ] }))
    await page.route('**/public/invitation-templates/category/**', (route) => {
      asked.push(new URL(route.request().url()).pathname.split('/').pop())
      return json(route, [{ id: 'g1', name: 'grad-academic', path: 'invitations/grad-academic', active: true }])
    })

    await page.goto('/en/event-category')
    // Two categories are open, so the choice is a question again; the prom is not one of them.
    await page.locator('button.cat').filter({ hasText: 'Graduation' }).click()
    if (!/event-basics/.test(page.url())) await page.getByRole('button', { name: /continue|next/i }).first().click()
    await expect(page).toHaveURL(/\/en\/event-basics/)

    await expect(page.getByLabel("Bride's Name")).toHaveCount(0)
    await page.getByRole('textbox').first().fill('Ana graduates')
    await page.getByLabel('Date', { exact: true }).fill('2099-06-12')
    await page.getByLabel('Start time').fill('19:30')
    await page.getByLabel('Venue', { exact: true }).fill('Ohrid')
    await page.getByLabel('Venue', { exact: true }).press('Enter')
    await expect(page).toHaveURL(/\/en\/event-invitations/)

    expect(asked).toContain('GRADUATION')
    await expect(page.getByTestId('invitation-card-personal').first()).toContainText('Ana graduates')
    await page.getByTestId('invitation-card-use').last().click()
    await expect(page).toHaveURL(/\/en\/invitations\/grad-academic\?.*new=1/)

    await page.getByTestId('editor-save').first().click()
    await expect(page.getByTestId('invitation-auth-dialog')).toBeVisible()
    await page.getByTestId('auth-gate-signup').click()
    await expect(page).toHaveURL(/\/en\/auth\/signup/)
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('invitation_draft_v1')))
    expect(saved.fullPayload).toMatchObject({
      name: 'Ana graduates', categoryType: 'GRADUATION', invitationName: 'grad-academic', date: '2099-06-12', time: '19:30',
    })
  })
}
