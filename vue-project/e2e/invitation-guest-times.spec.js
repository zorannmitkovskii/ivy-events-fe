import { test, expect } from '@playwright/test'

/**
 * A guest never reads a design's example ceremony (16:00) or reception (19:00)
 * as the event's own: only the entered times are shown, on every design. The
 * design's own demo keeps them.
 */
const json = (body) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
const EVENT = '99999999-9999-9999-9999-999999999999'
const DESIGNS = ['coastal-breeze', 'editorial', 'elegant-chateau', 'modern-collage', 'parisian-wedding', 'persian-wedding']
// These draw the place in this part too, so it keeps its title without times.
const WITH_PLACE = ['coastal-breeze', 'editorial', 'persian-wedding']

async function open(page, path, weddingDetails = []) {
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route(/\/v1\/api\//, (r) => r.fulfill(json({ success: true, data: [] })))
  await page.route('**/public/invitation-page/**', (r) => r.fulfill(json({
    event: {
      coupleNames: { bride: 'Елена', groom: 'Давид' }, eventCategory: 'WEDDING', status: 'ACTIVE',
      startDate: Date.UTC(2099, 5, 12, 11, 30), timezone: 'Europe/Skopje',
    },
    location: { venueName: 'Вила Парк', city: 'Охрид' }, agenda: [], ourStory: [], weddingDetails, ourStoryImages: [], collageImages: [],
  })))
  await page.goto(path)
  const details = page.locator('[data-edit-section="details"]')
  await expect(details).toBeAttached({ timeout: 20000 })
  return details
}

for (const design of DESIGNS) {
  test(`${design}: a guest sees no example times, only the entered ones`, async ({ page }) => {
    const details = await open(page, `/mk/invitations/${design}?eventId=${EVENT}`)
    // The event is on the page before its absent times are looked for.
    await expect(page.locator('body')).toContainText('Елена')
    await expect(details).not.toContainText(/16:00|19:00|Церемонија|Прием/)
    await expect(details.locator('h2')).toHaveCount(WITH_PLACE.includes(design) ? 1 : 0)
    if (WITH_PLACE.includes(design)) await expect(details).toContainText('Вила Парк')

    await page.unrouteAll()
    await open(page, `/mk/invitations/${design}?eventId=${EVENT}`, [
      { id: 'd2', type: 'RECEPTION', time: '20:15' }, { id: 'd1', type: 'CHURCH', time: '15:30' }])
    await expect(details).toContainText('15:30')
    await expect(details).toContainText('20:15')
    await expect(details.locator('h2')).toHaveCount(1)
  })
}

test('the design in the catalogue still shows what it can look like', async ({ page }) => {
  const details = await open(page, '/mk/invitations/coastal-breeze?preview=1&embed=1')
  await expect(details).toContainText('16:00')
  await expect(details).toContainText('19:00')
})
