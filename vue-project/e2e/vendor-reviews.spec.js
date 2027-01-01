/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** A checked review: private first, public with a separate yes, answered and objected to (VD-71). */
const EVENT = '11111111-1111-1111-1111-111111111111'
const ok = (route, data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data }) })
const bare = (route, data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) })
const fits = async (page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1)
const shot = (page, name) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true })
const WORD = { id: 'r-1', vendorId: 'v-1', rating: 4, comment: 'Точни и љубезни.', authorName: 'Ана', status: 'PUBLISHED', shown: true, reportCount: 0, createdAt: '2026-12-20T10:00:00Z', vendorResponse: null }

test.beforeEach(({ page }) => page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') }))

for (const width of [1280, 390]) {
  test(`a client rates a finished job, and agrees to show it separately (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await signIn(page, { userId: '33333333-3333-3333-3333-333333333333', eventId: EVENT, email: 'a@example.com' })
    let mine = null
    const saved = []
    await page.route('**/v1/api/**', (route) => {
      const path = new URL(route.request().url()).pathname.replace('/v1/api', '')
      if (path === '/inquiries/deals') return ok(route, [{ inquiryId: 'i-1', eventId: EVENT, vendorName: 'Студио Ехо', inquiryStatus: 'QUOTED', askedAt: '2026-10-01T10:00:00Z', quote: null,
        booking: { id: 'b-1', eventId: EVENT, title: 'Цел ден', startsAt: '2026-12-12T14:00:00Z', endsAt: '2026-12-12T22:00:00Z', stage: 'COMPLETED', clientConfirmedAt: '2026-10-21T10:00:00Z', vendorConfirmedAt: '2026-10-22T10:00:00Z' } }])
      if (path === '/bookings/b-1/review') {
        if (route.request().method() === 'PUT') { saved.push(route.request().postDataJSON()); mine = { ...WORD, ...saved.at(-1) } }
        return ok(route, { open: true, mine })
      }
      return ok(route, [])
    })
    await page.goto('/mk/dashboard/events/quotes')
    const box = page.getByTestId('client-review')
    await box.getByTestId('review-open').click()
    await box.locator('fieldset label').nth(3).click()
    await box.getByLabel(/Што беше добро/).fill('Точни и љубезни.')
    await shot(page, `review-write-${width}`)
    await box.getByRole('button', { name: 'Зачувај' }).click()
    await expect(box.getByTestId('review-standing')).toHaveText('Го гледа само добавувачот.')
    await box.getByRole('button', { name: 'Измени' }).click()
    await box.getByTestId('review-shown').check()
    await box.getByLabel('Име што се прикажува').fill('Ана')
    await box.getByRole('button', { name: 'Зачувај' }).click()
    await expect(box.getByTestId('review-standing')).toHaveText('Јавно прикажана на профилот.')
    expect(saved).toEqual([{ rating: 4, comment: 'Точни и љубезни.', authorName: null, shown: false }, { rating: 4, comment: 'Точни и љубезни.', authorName: 'Ана', shown: true }])
    await fits(page)
  })

  test(`a vendor answers and objects, and removes nothing (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await signIn(page, { userId: '33333333-3333-3333-3333-333333333333', eventId: 'none', roles: ['VENDOR'], email: 'v@example.com' })
    const sent = []
    await page.route('**/v1/api/**', (route) => {
      const path = new URL(route.request().url()).pathname.replace('/v1/api', '')
      if (path === '/vendor-portal/me') return bare(route, { vendorId: 'v-1', slug: 'eho', name: 'Студио Ехо', type: 'PHOTOGRAPHY', capabilities: [], approvalStatus: 'APPROVED' })
      if (path === '/me/privileges') return ok(route, [{ type: 'VENDOR', owner: true, privileges: ['vendor:overview', 'vendor:profile'] }])
      if (path === '/vendor-portal/reviews') return ok(route, [WORD, { ...WORD, id: 'r-2', rating: 2, comment: 'Доцнеа.', shown: false, authorName: null }])
      if (path.startsWith('/vendor-portal/reviews/') || path.endsWith('/report')) {
        sent.push([path, route.request().postDataJSON()])
        return ok(route, { ...WORD, vendorResponse: 'Ви благодариме!' })
      }
      return ok(route, null)
    })
    await page.goto('/mk/vendor/reviews')
    await expect(page.getByTestId('review-average')).toHaveText('Јавен просек 4 од 1 оцени')
    const [open, closed] = [page.getByTestId('vendor-review').first(), page.getByTestId('vendor-review').last()]
    await expect(closed).toContainText('Приватна')
    await open.getByTestId('review-answer').click()
    await open.getByLabel('Одговор од добавувачот').fill('Ви благодариме!')
    await open.getByRole('button', { name: 'Зачувај' }).click()
    await expect(open).toContainText('Ви благодариме!')
    await closed.getByRole('button', { name: 'Пријави' }).click()
    await expect(page.getByTestId('report-send')).toBeDisabled()
    await page.getByLabel('Што не е во ред?').fill('Не е наш клиент')
    await page.getByTestId('report-send').click()
    await expect(closed.getByRole('status')).toHaveText('Пријавено')
    expect(sent).toEqual([['/vendor-portal/reviews/r-1/response', { response: 'Ви благодариме!' }], ['/reviews/r-2/report', { reason: 'Не е наш клиент' }]])
    await expect(page.getByRole('button', { name: /избриши/i })).toHaveCount(0)
    await fits(page)
    await shot(page, `review-vendor-${width}`)
  })
}

test('an administrator hides one only with a reason', async ({ page }) => {
  await signIn(page, { userId: '33333333-3333-3333-3333-333333333333', eventId: 'none', roles: ['ADMIN'], email: 'x@example.com' })
  let waiting = [{ review: { ...WORD, reportCount: 2, status: 'PUBLISHED' }, vendorName: 'Студио Ехо', reasons: ['Навреда', 'Лажна'] }]
  await page.route('**/v1/api/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace('/v1/api', '')
    if (path === '/reviews/queue') return ok(route, waiting)
    if (path === '/reviews/r-1/moderate') { expect(route.request().postDataJSON()).toEqual({ decision: 'HIDDEN', note: 'Навреда кон вработен' }); waiting = []; return ok(route, WORD) }
    return ok(route, [])
  })
  await page.goto('/mk/admin/vendor-queue')
  await page.getByRole('button', { name: 'Пријавени рецензии' }).click()
  const one = page.getByTestId('reported-review')
  await expect(one.getByRole('button', { name: 'Скриј ја' })).toBeDisabled()
  await shot(page, 'review-admin')
  await one.getByRole('textbox').fill('Навреда кон вработен')
  await one.getByRole('button', { name: 'Скриј ја' }).click()
  await expect(page.getByText('Нема пријавени рецензии.')).toBeVisible()
})
