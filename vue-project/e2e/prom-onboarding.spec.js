import { test, expect } from '@playwright/test'

/**
 * Proms are open for creating: from the category card, through a title instead
 * of a couple, to a prom design in the editor with its school fields, and the
 * draft that Save would send.
 */

const CARD = (category, available, types) => ({
  category, available, featured: category === 'WEDDING', order: 1, tint: 'night',
  sample: { mk: 'Генерација 2026', en: 'Class of 2026', sq: 'Gjenerata 2026' }, types,
})

for (const viewport of [{ width: 1400, height: 900 }, { width: 390, height: 844 }]) {
  test(`a guest makes a prom invitation (${viewport.width}px)`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.addInitScript(() => {
      localStorage.setItem('cookie_consent', 'rejected')
      localStorage.setItem('lang', 'en')
    })
    const json = (route, body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
    const asked = []
    await page.route('**/v1/api/**', (route) => json(route, { success: true, data: null }))
    await page.route('**/public/event-categories', (route) => json(route, { success: true, data: [
      CARD('WEDDING', true, ['WEDDING']), CARD('PROM', true, ['PROM']),
    ] }))
    await page.route('**/public/invitation-templates/category/**', (route) => {
      asked.push(new URL(route.request().url()).pathname.split('/').pop())
      return json(route, [{ id: 'p1', name: 'prom-ticket', path: 'invitations/prom-ticket', active: true }])
    })

    await page.goto('/en/event-category')
    await page.locator('button.cat').filter({ hasText: 'Prom' }).click({ timeout: 15000 })
    if (!/event-basics/.test(page.url())) await page.getByRole('button', { name: /continue|next/i }).first().click()
    await expect(page).toHaveURL(/\/en\/event-basics/)

    await expect(page.getByLabel("Bride's Name")).toHaveCount(0)
    await page.getByRole('textbox').first().fill('Marija Petrovska')
    await page.getByLabel('Date', { exact: true }).fill('2099-05-15')
    await page.getByLabel('Start time').fill('20:30')
    await page.getByLabel('Venue', { exact: true }).fill('Ohrid')
    await page.getByLabel('Venue', { exact: true }).press('Enter')
    await expect(page).toHaveURL(/\/en\/event-invitations/)

    expect(asked).toContain('PROM')
    await expect(page.getByTestId('invitation-card-personal').first()).toContainText('Marija Petrovska')
    await page.getByTestId('invitation-card-use').last().click()
    await expect(page).toHaveURL(/\/en\/invitations\/prom-ticket\?.*new=1/)

    if (viewport.width > 1000) {
      const sidebar = page.locator('aside.edit-sidebar')
      await sidebar.locator('[data-section-trigger="school"]').click()
      await sidebar.locator('[data-school-field="klas"]').fill('IV-3')
    }
    await page.getByTestId('editor-save').first().click()
    await expect(page.getByTestId('invitation-auth-dialog')).toBeVisible()
    await page.getByTestId('auth-gate-signup').click()
    await expect(page).toHaveURL(/\/en\/auth\/signup/)
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('invitation_draft_v1')))
    expect(saved.fullPayload).toMatchObject({
      name: 'Marija Petrovska', categoryType: 'PROM', invitationName: 'prom-ticket', date: '2099-05-15', time: '20:30',
      schoolInfo: { school: '', klas: viewport.width > 1000 ? 'IV-3' : '', generation: '' },
    })
  })
}
