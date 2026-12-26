import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { signIn } from './support/session.js'

/** TD-17 — the card dialog in a real browser, on a computer and on a phone. The API is stubbed. */

const EVENT_ID = '8924484d-ff82-43f2-b8e2-405813312db9'
const USER_ID = '11111111-1111-1111-1111-111111111111'
const texts = (lang) => JSON.parse(readFileSync(new URL(`../src/i18n/locales/${lang}.json`, import.meta.url), 'utf8')).printCard

async function openLinks(page, lang) {
  const asked = []
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  // An A4 sheet drawn by the page itself stands in for the server's picture.
  await page.route('**/v1/api/**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (path.endsWith('/print-card/preview')) {
      asked.push(request.postDataJSON())
      return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1273"><rect width="900" height="1273" fill="#fff"/></svg>' })
    }
    if (path.endsWith('/print-card')) return route.fulfill({ contentType: 'application/pdf', body: '%PDF-1.4' })
    const data = path.endsWith('/add-ons') ? { packages: ['INV_PRO'], onSale: [], owned: [], upgradeCredits: {} }
      : path.endsWith(`/events/${EVENT_ID}`) ? { id: EVENT_ID, name: 'Ана и Марко', status: 'ACTIVE', galleryUrl: `http://localhost/${lang}/gallery?eventId=${EVENT_ID}` }
        : null
    const bare = ['/events/workspace', '/v1/api/guests', '/event-tables'].some((end) => path.endsWith(end))
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify(bare ? [] : { success: true, data }) })
  })
  await signIn(page, { userId: USER_ID, eventId: EVENT_ID, lang, roles: ['USER'] })
  await page.goto(`/${lang}/dashboard/events/invitation-links`)
  await page.getByTestId('print-card-gallery').click()
  return asked
}

for (const [name, viewport] of [['computer', { width: 1280, height: 800 }], ['phone', { width: 375, height: 812 }]]) {
  for (const lang of ['mk', 'sq', 'en']) {
    test(`${name}, ${lang}: pick, see and download the card`, async ({ page }) => {
      await page.setViewportSize(viewport)
      const asked = await openLinks(page, lang)
      const t = texts(lang)
      const dialog = page.getByRole('dialog', { name: t.gallery.dialog })
      await expect(dialog.getByTestId('print-card-preview')).toBeVisible()

      await dialog.getByRole('radio', { name: t.style.FLORAL }).check()
      await dialog.getByRole('radio', { name: t.size.A4 }).check()
      await expect.poll(() => asked.at(-1)).toMatchObject({ style: 'FLORAL', size: 'A4', lang })

      // Nothing sticks out sideways, and no option's text is cut.
      expect(await dialog.evaluate((el) => [...el.querySelectorAll('.pcd-body, .pcd-option, .pcd-form')]
        .filter((n) => n.scrollWidth > n.clientWidth + 1).map((n) => n.textContent.trim()))).toEqual([])

      // The picture stays in its own place, not over the choices.
      expect(await dialog.evaluate((el) => el.querySelector('.pcd-picture').getBoundingClientRect().bottom
        <= el.querySelector('.pcd-stage').getBoundingClientRect().bottom)).toBe(true)

      const file = page.waitForEvent('download')
      await dialog.getByTestId('print-card-download').click()
      expect((await file).suggestedFilename()).toBe('ivy-qr-gallery-a4.pdf')

      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)
      await expect(page.getByTestId('print-card-gallery')).toBeFocused()
    })
  }
}
