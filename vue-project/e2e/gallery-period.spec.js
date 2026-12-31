import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** US-12: the guest's link opens its own event's gallery, standalone too, and says what is closed before photos are picked; the couple see until when. */
const MINE = '89898989-8989-8989-8989-898989898989'
const OTHER = '90909090-9090-9090-9090-909090909090'
const PIXEL = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64')

async function guest(page, events) {
  const uploads = []
  const json = (body, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route('**/v1/api/**', (route) => route.fulfill(json({ success: true, data: null })))
  await page.route('**/public/media/**', (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const id = url.searchParams.get('eventId')
    const event = events[id]
    if (!event || request.headers()['x-gallery-token'] !== event.token) return route.fulfill(json({ success: false, data: { errorCode: 'GALLERY_LINK_INVALID' } }, 403))
    if (url.pathname.endsWith('/gallery')) return route.fulfill(json({ success: true, data: { eventName: event.name, closed: event.closed ?? null, uploadUntil: '2099-07-12' } }))
    if (url.pathname.endsWith('/upload')) { uploads.push(id); return route.fulfill(json({ success: true, data: [] })) }
    return route.fulfill(json({ success: true, data: null }))
  })
  return uploads
}

test('a standalone gallery takes a photo into its own event; another event\'s token opens nothing', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const uploads = await guest(page, { [MINE]: { token: 'mine', name: 'Галерија Ана' }, [OTHER]: { token: 'other', name: 'Галерија Марко' } })
  await page.goto(`/mk/gallery?eventId=${MINE}&t=mine`)
  await expect(page.getByTestId('gallery-event')).toHaveText('Галерија Ана')
  await expect(page.locator('.until')).toHaveText('Прикачување до 12 јули 2099.')
  await page.locator('input[type=file]').setInputFiles({ name: 'slika.gif', mimeType: 'image/gif', buffer: PIXEL })
  await page.locator('.upload-btn').click()
  await expect(page.locator('.success-msg')).toBeVisible()
  expect(uploads).toEqual([MINE])
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT })

  for (const broken of [`?eventId=${OTHER}&t=mine`, `?eventId=${MINE}`, '']) {
    await page.goto(`/mk/gallery${broken}`)
    await expect(page.getByTestId('gallery-link-invalid')).toBeVisible()
    await expect(page.locator('.dropzone')).toHaveCount(0)
    await expect(page.locator('body')).not.toContainText('Галерија Марко')
  }
})

for (const [closed, says] of [
  ['BR_GALLERY_UPLOAD_CLOSED', 'Рокот за прикачување слики помина'],
  ['BR_GALLERY_EXPIRED', 'Периодот на оваа галерија заврши'],
  ['BR_GALLERY_NOT_OPEN', 'Галеријата уште не прима слики'],
]) {
  test(`the guest is told before picking: ${closed}`, async ({ page }) => {
    await guest(page, { [MINE]: { token: 'mine', name: 'Галерија Ана', closed } })
    await page.goto(`/mk/gallery?eventId=${MINE}&t=mine`)
    await expect(page.getByTestId('gallery-closed')).toContainText(says)
    await expect(page.locator('.dropzone')).toHaveCount(0)
  })
}

test('the couple see the dates, and after the end what they can still do', async ({ page }) => {
  let period = { closed: null, uploadUntil: '2099-07-12', accessUntil: '2100-06-01' }
  const json = (body) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route('**/v1/api/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith(`/events/${MINE}`)) return route.fulfill(json({ id: MINE, name: 'Галерија Ана', categoryType: 'GALLERY', status: 'ACTIVE' }))
    if (path.endsWith('/events')) return route.fulfill(json([{ id: MINE, categoryType: 'GALLERY', status: 'ACTIVE' }]))
    if (path.endsWith('/add-ons')) return route.fulfill(json({ success: true, data: { packages: ['GALLERY_BASIC'], hasGallery: true, galleryPeriod: period, onSale: [], owned: [] } }))
    return route.fulfill(json({ success: true, data: null }))
  })
  await page.route('**/public/media?**', (route) => route.fulfill(json({ success: true, data: { content: [{ id: 'p-1', fileUrl: 'https://files.test/1.jpg', thumbUrl: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', fileType: 'image/jpeg' }], last: true, totalElements: 1 } })))
  await signIn(page, { userId: '12121212-1212-1212-1212-121212121212', eventId: MINE, roles: ['USER'], packages: ['GALLERY_BASIC'] })

  const says = page.getByTestId('gallery-period')
  await page.goto('/mk/dashboard/events/gallery')
  await expect(says).toHaveText('Гостите прикачуваат до 12 јули 2099. Галеријата е достапна до 1 јуни 2100.')
  period = { closed: 'BR_GALLERY_UPLOAD_CLOSED', uploadUntil: '2026-07-12', accessUntil: '2099-06-01' }
  await page.reload()
  await expect(says).toContainText('преземете ги дотогаш')
  await expect(says.getByRole('button')).toHaveCount(0)
  period = { closed: 'BR_GALLERY_EXPIRED', uploadUntil: '2025-07-12', accessUntil: '2026-06-01' }
  await page.reload()
  await expect(says).toContainText('истече на 1 јуни 2026')
  await expect(page.getByRole('button', { name: 'Преземи сите' })).toBeVisible()
  await says.getByRole('button', { name: 'Види ги пакетите' }).click()
  await expect(page).toHaveURL(/packages/)
})
