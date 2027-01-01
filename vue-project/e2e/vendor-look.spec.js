/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** Looks of the microsite: tried out in private, published on a yes, taken back into the draft (VD-67). */

const ME = { vendorId: 'v-1', slug: 'eho', name: 'Студио Ехо', type: 'PHOTOGRAPHY', capabilities: ['GALLERY', 'MEDIA_LINKS'], approvalStatus: 'APPROVED' }
const PHOTO = 'data:image/gif;base64,R0lGODlhAQABAAAAACw='
const MEDIA = [1, 2, 3].map((n) => ({ id: `m-${n}`, kind: 'IMAGE', url: PHOTO, thumbnailUrl: PHOTO, title: `Слика ${n}`, cover: n === 1 }))

async function open(page, width, path) {
  const sent = []
  const site = { theme: 'CLASSIC', published: true, sections: { gallery: true, services: true, faq: true }, slug: 'eho', domainStatus: 'NONE', content: {}, version: 2, changed: false }
  await page.setViewportSize({ width, height: 900 })
  await signIn(page, { userId: '33333333-3333-3333-3333-333333333333', eventId: 'none', roles: ['VENDOR'], email: 'v@example.com' })
  await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
  await page.route('**/v1/api/**', (route) => {
    const asked = route.request()
    const url = new URL(asked.url())
    const at = url.pathname.replace('/v1/api', '')
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
    const ok = (data) => json({ success: true, data })
    if (asked.method() !== 'GET') sent.push(at + url.search)
    if (at === '/vendor-portal/me') return json(ME)
    if (at === '/me/privileges') return ok([{ type: 'VENDOR', owner: true, privileges: ['vendor:overview', 'vendor:profile'] }])
    if (at === '/vendor-portal/media') return json(MEDIA)
    if (at.endsWith('/microsite/theme')) return ok(Object.assign(site, { theme: asked.postDataJSON().theme, changed: true }))
    if (at.endsWith('/microsite/publish')) return ok(Object.assign(site, { version: site.version + 1, changed: false }))
    if (at.endsWith('/restore')) return ok(Object.assign(site, { theme: 'GALLERY', changed: true }))
    if (at.endsWith('/microsite/versions')) return ok([2, 1].map((number, n) => ({ number, theme: n ? 'GALLERY' : 'CLASSIC', publishedAt: '2026-12-30T10:00:00Z', live: !n })))
    if (at === '/vendor-portal/microsite') return ok(site)
    if (at.endsWith('/microsite/preview')) return ok({ profile: { ...ME, city: 'Скопје' }, theme: site.theme, media: MEDIA, sections: site.sections, details: {}, services: [],
      content: { hero: { title: 'Моменти', mediaId: 'm-1' }, services: [{ name: 'Свадби' }], gallery: MEDIA.map((item) => ({ mediaId: item.id })), chapters: [], eventTypes: [] } })
    return ok(at === '/vendor-portal/tags' ? [] : null)
  })
  await page.goto(path)
  return sent
}
const shot = (page, name) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true })

for (const width of [1280, 390]) {
  test(`a new look waits for a yes, and an old version comes back into the draft (${width})`, async ({ page }) => {
    const sent = await open(page, width, '/mk/vendor/microsite')
    await page.getByRole('button', { name: /Уреднички|Текстуален|04/ }).first().click()
    await expect(page.getByTestId('microsite-waiting')).toBeVisible()
    expect(sent.some((one) => one.includes('publish'))).toBe(false)
    await shot(page, `look-${width}`)
    await page.getByTestId('publish-version').click()
    await page.getByRole('button', { name: 'Објави', exact: true }).last().click()
    await expect(page.getByTestId('microsite-waiting')).toHaveCount(0)
    await page.getByTestId('microsite-versions').getByRole('button', { name: 'Врати ја' }).click()
    await expect(page.getByText('Избришаните фотографии не се враќаат')).toBeVisible()
    await page.getByRole('button', { name: 'Врати ја' }).last().click()
    await expect(page.getByTestId('microsite-waiting')).toBeVisible()
    expect(sent).toEqual(['/vendor-portal/microsite/theme', '/vendor-portal/microsite/publish?live=true', '/vendor-portal/microsite/versions/1/restore'])
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1)
  })

  test(`every look shows the same pictures and words in the private preview (${width})`, async ({ page }) => {
    const sent = await open(page, width, '/mk/vendor/microsite/preview')
    for (const model of ['classic', 'gallery', 'scene', 'textual']) {
      await page.locator('.themes button').nth(['classic', 'gallery', 'scene', 'textual'].indexOf(model)).click()
      const site = page.locator(`[data-model="${model}"]`)
      await expect(site.getByRole('heading', { level: 1 })).toContainText('Моменти')
      // The scene tells a story in chapters; it lists neither services nor the gallery.
      if (model !== 'scene') {
        await expect(site).toContainText('Свадби')
        await expect(site.locator('.photo').first()).toBeVisible()
      }
      // The page hides what sticks out, so the form is measured itself.
      const form = await site.locator('.ms-form').boundingBox()
      if (form) expect(form.x + form.width).toBeLessThanOrEqual(width)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1)
    }
    expect(sent).toEqual([])
  })
}
