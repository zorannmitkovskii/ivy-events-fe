import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** US-04: the overview and the gallery say the same about a locked, an empty, a full and an unread gallery. */
const EVENT = '34343434-3434-3434-3434-343434343434'
const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'
const photo = (n) => ({ id: `p-${n}`, fileUrl: `https://files.test/${n}.jpg`, thumbUrl: PIXEL, fileType: 'image/jpeg' })

async function setUp(page, { hasGallery, photos = [], roles = ['USER'] }) {
  const state = { broken: false }
  const json = (body, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route('**/v1/api/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith(`/events/${EVENT}`)) return route.fulfill(json({ id: EVENT, name: 'Ана & Марко', categoryType: 'WEDDING', status: 'ACTIVE' }))
    if (path.endsWith('/events')) return route.fulfill(json([{ id: EVENT, categoryType: 'WEDDING', status: 'ACTIVE' }]))
    if (path.endsWith('/add-ons')) return route.fulfill(json({ success: true, data: { packages: [hasGallery ? 'INV_PREMIUM' : 'INV_BASIC'], hasGallery, onSale: [], owned: [] } }))
    return route.fulfill(json({ success: true, data: null }))
  })
  // As the server sends it: a page inside the envelope.
  await page.route('**/public/media?**', (route) => {
    if (state.broken) return route.fulfill(json({ message: 'x' }, 500))
    const query = new URL(route.request().url()).searchParams
    const [at, size] = [Number(query.get('page')), Number(query.get('size'))]
    const content = photos.slice(at * size, (at + 1) * size)
    return route.fulfill(json({ success: true, data: { content, last: (at + 1) * size >= photos.length, totalElements: photos.length } }))
  })
  await signIn(page, { userId: '12121212-1212-1212-1212-121212121212', eventId: EVENT, roles })
  return state
}

const overview = async (page) => {
  await page.goto('/mk/dashboard/events/overview')
  return page.getByTestId('gallery-preview')
}
const gallery = (page) => page.goto('/mk/dashboard/events/gallery')

test('without a gallery both explain the package and neither asks for photos', async ({ page }) => {
  await setUp(page, { hasGallery: false })
  const card = await overview(page)
  await expect(card).toContainText('ти треба пакет со галерија')
  await expect(card).not.toContainText('Уште нема фотографии')
  await gallery(page)
  await expect(page.locator('.no-access-card')).toContainText('ти треба пакет со галерија')
  await expect(page.locator('main')).not.toContainText('Уште нема фотографии')
})

test('an empty gallery of one\'s own offers no upgrade', async ({ page }) => {
  await setUp(page, { hasGallery: true })
  const card = await overview(page)
  await expect(card).toContainText('Уште нема фотографии')
  await expect(card).not.toContainText('пакет')
  await gallery(page)
  await expect(page.locator('main')).toContainText('Гостите ги прикачуваат преку линкот')
  await expect(page.locator('.no-access-card')).toHaveCount(0)
})

test('the number is the same on both, also when only some are shown', async ({ page }) => {
  await setUp(page, { hasGallery: true, photos: Array.from({ length: 8 }, (_, n) => photo(n)) })
  const card = await overview(page)
  await expect(card.getByTestId('gallery-count')).toHaveText('Вкупно фотографии и видеа: 8')
  await expect(card.locator('img')).toHaveCount(6)
  await expect(card.locator('img').first()).toHaveAttribute('src', PIXEL)
  await gallery(page)
  await expect(page.getByTestId('gallery-count')).toHaveText('Вкупно фотографии и видеа: 8')
})

test('a gallery that could not be read is not an empty one, and can be asked for again', async ({ page }) => {
  const state = await setUp(page, { hasGallery: true, photos: [photo(1)] })
  state.broken = true
  const card = await overview(page)
  await expect(card.getByRole('alert')).toContainText('Неуспешно вчитување')
  await expect(card).not.toContainText('Уште нема фотографии')
  state.broken = false
  await card.getByRole('button').click()
  await expect(card.getByTestId('gallery-count')).toBeVisible()

  state.broken = true
  await gallery(page)
  await expect(page.getByTestId('gallery-error')).toBeVisible()
  await expect(page.locator('main')).not.toContainText('Уште нема фотографии')
  state.broken = false
  await page.getByTestId('gallery-retry').click()
  await expect(page.locator('.gallery-item')).toHaveCount(1)
})
