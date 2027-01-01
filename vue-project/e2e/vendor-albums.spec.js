/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** Albums of the portfolio and a video with a way out (VD-68). */

const ME = { vendorId: 'v-1', slug: 'eho', name: 'Студио Ехо', type: 'PHOTOGRAPHY', capabilities: ['GALLERY', 'MEDIA_LINKS'], approvalStatus: 'APPROVED' }
const PHOTO = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="40" height="30"%3E%3Crect width="40" height="30" fill="%23879"/%3E%3C/svg%3E'
const MEDIA = [...[1, 2, 3].map((n) => ({ id: `m-${n}`, kind: 'IMAGE', url: PHOTO, thumbnailUrl: PHOTO, title: `Слика ${n}`, alt: `Опис ${n}`, cover: n === 1 })),
  { id: 'm-4', kind: 'VIDEO', url: 'https://youtu.be/dQw4w9WgXcQ', title: 'Свадбен филм' }, { id: 'm-5', kind: 'VIDEO', url: 'https://www.studio.mk/reel', title: 'Шоурил' }]
const ok = (route, data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(status === 200 ? { success: true, data } : { success: false, message: data }) })
const fits = async (page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1)
const shot = (page, name) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true })
const cookies = (page) => page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })

for (const width of [1280, 390]) {
  test(`a work is in one album, and a bad video link keeps what was typed (${width})`, async ({ page }) => {
    let albums = [{ id: 'a-1', title: 'Свадби', mediaIds: ['m-1'] }]
    await page.setViewportSize({ width, height: 900 })
    await signIn(page, { userId: '33333333-3333-3333-3333-333333333333', eventId: 'none', roles: ['VENDOR'], email: 'v@example.com' })
    await cookies(page)
    await page.route('**/v1/api/**', (route) => {
      const at = new URL(route.request().url()).pathname.replace('/v1/api', '')
      const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
      if (at === '/vendor-portal/me') return json(ME)
      if (at === '/me/privileges') return ok(route, [{ type: 'VENDOR', owner: true, privileges: ['vendor:overview', 'vendor:profile', 'vendor:portfolio'] }])
      if (at === '/vendor-portal/media') return json(MEDIA)
      if (at === '/vendor-portal/media/links') return ok(route, 'Линкот не води до видео. Отвори го видеото и копирај ја неговата адреса.', 400)
      if (at === '/vendor-portal/albums') {
        if (route.request().method() === 'PUT') albums = route.request().postDataJSON().albums.map((one, n) => ({ ...one, id: one.id ?? `a-${n + 1}` }))
        return ok(route, albums)
      }
      return ok(route, at === '/vendor-portal/tags' ? [] : null)
    })
    await page.goto('/mk/vendor/portfolio')
    const box = page.getByTestId('portfolio-albums')
    await box.getByRole('button', { name: 'Додади албум' }).click()
    await box.getByTestId('album-title').last().fill('Портрети')
    await expect(box).toContainText('Празен албум не се гледа')
    await box.locator('fieldset').last().getByText('Слика 1').click()
    await expect(box.locator('fieldset').first()).toContainText('Празен албум не се гледа')
    await shot(page, `albums-${width}`)
    await box.getByRole('button', { name: 'Зачувај' }).click()
    await expect(box.getByRole('status')).toHaveText('Зачувано.')
    expect(albums).toEqual([{ id: 'a-1', title: 'Свадби', mediaIds: [] }, { id: 'a-2', title: 'Портрети', mediaIds: ['m-1'] }])

    await page.locator('.link-form input').first().fill('Мојот филм')
    await page.locator('.link-form input').last().fill('https://youtube.com/@studio')
    await page.locator('.link-form button').click()
    await expect(page.getByRole('alert')).toContainText('не води до видео')
    await expect(page.locator('.link-form input').first()).toHaveValue('Мојот филм')
    await expect(page.locator('.link-form input').last()).toHaveValue('https://youtube.com/@studio')
    await fits(page)
  })

  test(`visitors see albums; the video is asked for only on play, and has a link (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await cookies(page)
    const asked = []
    await page.route(/youtube-nocookie|vimeo/, (route) => { asked.push(route.request().url()); return route.fulfill({ contentType: 'text/html', body: '<p>video</p>' }) })
    await page.route('**/v1/api/**', (route) => ok(route, route.request().url().includes('/public/microsite') ? {
      profile: { ...ME, city: 'Скопје' }, theme: 'CLASSIC', slug: 'eho', media: MEDIA, sections: {}, details: {}, services: [],
      albums: [{ id: 'a-1', title: 'Свадби', mediaIds: ['m-1', 'm-2', 'm-4'] }, { id: 'a-2', title: 'Празен', mediaIds: [] }],
      content: { hero: { title: 'Моменти', mediaId: 'm-1' }, services: [], gallery: [], chapters: [], eventTypes: [] },
    } : null))
    await page.goto('/mk/s/eho')
    const box = page.getByTestId('microsite-albums')
    await expect(box.getByRole('heading')).toHaveText(['Свадби'])
    await expect(box.getByAltText('Опис 2')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Шоурил ↗' })).toHaveAttribute('href', 'https://www.studio.mk/reel')
    await shot(page, `albums-site-${width}`)
    expect(asked).toEqual([])
    const form = await page.locator('.ms-form').boundingBox()
    expect(form.x + form.width).toBeLessThanOrEqual(width)
    expect(form.width).toBeGreaterThan(300)
    await box.getByRole('button', { name: 'Пушти: Свадбен филм' }).click()
    await expect(box.locator('iframe')).toHaveAttribute('src', /youtube-nocookie\.com\/embed\/dQw4w9WgXcQ/)
    await expect(box.getByRole('link', { name: 'Свадбен филм ↗' })).toHaveAttribute('href', 'https://youtu.be/dQw4w9WgXcQ')
    await fits(page)
  })
}
