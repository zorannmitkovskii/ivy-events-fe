import { test, expect } from '@playwright/test'

/**
 * Tasks 04 and 20 (28.12): a trial wedding with its own basics still has the
 * design's example ceremony and reception times. The preview says so above the
 * invitation, on the public and the private link, and its main button leads
 * there until they are settled; then it leads on to the account.
 */
const json = (body) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })

async function preview(page, lang = 'mk') {
  await page.addInitScript((l) => {
    localStorage.setItem('cookie_consent', 'rejected')
    localStorage.setItem('lang', l)
    if (!localStorage.getItem('onboarding_state_v1')) {
      localStorage.setItem('onboarding_state_v1', JSON.stringify({
        selectedCategory: 'WEDDING', invitationPath: 'invitations/coastal-breeze',
        eventDetails: { brideName: 'Ема', groomName: 'Дарко', date: '2099-06-12', time: '18:00', timezone: 'Europe/Skopje', location: { name: 'Хотел Парк', address: '' } },
      }))
    }
  }, lang)
  await page.route(/\/v1\/api\//, (r) => r.fulfill(json({ success: true, data: [] })))
  await page.goto(`/${lang}/invitations/coastal-breeze?new=1&edit=true`)
  await page.getByTestId('preview-as-guest').first().click({ timeout: 30000 })
  await expect(page).toHaveURL(/preview=1/)
}

const check = (page, id) => page.locator(`[data-check="details:${id}"]`)

for (const [name, viewport] of [['computer', { width: 1366, height: 850 }], ['phone', { width: 390, height: 844 }]]) {
  test.describe(name, () => {
    test.use({ viewport })

    test('example times: seen at once, changed, hidden, and only then on to the account', async ({ page }) => {
      await preview(page)
      const next = page.getByTestId('preview-next')
      await expect(next).toHaveText('Провери ги деталите')
      await expect(page.getByTestId('publish-readiness')).toHaveAttribute('data-ready', 'false')
      await expect(check(page, 'ceremony')).toContainText('Проверете го часот за церемонијата. 16:00 е од примерот.')
      // Above the invitation, not in it, and nothing sideways.
      const strip = await page.getByTestId('preview-checks').boundingBox()
      const frame = await page.locator('.inv-layout__preview').boundingBox()
      expect(strip.y + strip.height).toBeLessThanOrEqual(frame.y)
      const actions = await next.boundingBox()
      if (name === 'phone') expect(actions.y).toBeGreaterThanOrEqual(frame.y + frame.height)
      expect(actions.y + actions.height).toBeLessThanOrEqual(viewport.height)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width)

      // The private link asks the same.
      await page.locator('[data-link="private"]').click()
      await expect(page).toHaveURL(/isPrivate=true/)
      await expect(check(page, 'ceremony')).toBeVisible()

      // "Change the time" opens that very field; back in the preview the focus is on what is left.
      await check(page, 'ceremony').locator('[data-action="edit"]').click()
      await expect(page).toHaveURL(/edit=true/)
      const hours = page.locator('[data-open-section="details"] .time-selects select').first()
      await expect(hours).toBeFocused()
      await hours.selectOption('17')
      await page.getByTestId(name === 'phone' ? 'sheet-preview-as-guest' : 'preview-as-guest').click()
      await expect(check(page, 'ceremony')).toHaveCount(0)
      await expect(check(page, 'reception').locator('[data-action="edit"]')).toBeFocused()

      await check(page, 'reception').locator('[data-action="hide"]').click()
      await expect(page.getByTestId('publish-readiness')).toHaveAttribute('data-ready', 'true')
      await expect(next).toBeFocused()
      await expect(next).toHaveText('Зачувај на сметка')
      const details = page.locator('[data-edit-section="details"]')
      await expect(details).toContainText('17:00')
      await expect(details).not.toContainText('19:00')

      await next.click()
      await expect(page.getByRole('dialog')).toBeVisible()
      await expect(page).toHaveURL(/preview=1/)
    })
  })
}
