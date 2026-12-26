import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'
import { openSection } from './support/editor.js'

/**
 * A prom invitation's school, class and generation: typed in the editor, saved
 * with the event, undone like any other change, and drawn for the guests. What
 * is empty is left out; the example school is on the design's own demo only.
 */

const EVENT = '88888888-8888-8888-8888-888888888888'
const json = (body, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })
const PAGE = {
  event: { coupleNames: { bride: 'Ива Ристова' }, eventCategory: 'PROM', startDate: Date.UTC(2099, 5, 12, 18, 30), timezone: 'Europe/Skopje' },
  agenda: [], ourStory: [], weddingDetails: [], ourStoryImages: [], collageImages: [],
}
const SCHOOL = { school: 'Гимназија „Јосип Броз“', klas: 'IV-7', generation: 'Генерација 2095 – 2099' }

async function stub(page, schoolInfo = null) {
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route('**/v1/api/**', (route) => route.fulfill(json({ success: true, data: null })))
  await page.route('**/public/invitation-templates/category/**', (route) => route.fulfill(json([])))
  await page.route('**/public/invitation-page/**', (route) => route.fulfill(json({ ...PAGE, schoolInfo })))
}

const drawn = (page) => page.getByTestId('animated-invitation').locator('iframe').first().contentFrame()

test('typed in the editor: on the invitation at once, saved, undone', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  await stub(page)
  const saved = []
  await page.route(`**/v1/api/events/full/${EVENT}`, (route) => {
    const body = route.request().postDataBuffer()?.toString('utf8') || ''
    saved.push(JSON.parse(body.slice(body.indexOf('{'), body.lastIndexOf('}') + 1)).schoolInfo)
    return route.fulfill(json({ success: true, data: { event: { id: EVENT }, eventDetails: [], agendas: [], ourStories: [], ourStoryImages: [] } }))
  })
  await signIn(page, { userId: '66666666-6666-6666-6666-666666666666', eventId: EVENT, lang: 'mk', roles: ['USER'] })
  await page.goto(`/mk/invitations/prom-ticket?edit=true&eventId=${EVENT}`)
  const sidebar = page.locator('aside.edit-sidebar')
  await openSection(sidebar, 'school')
  await expect(drawn(page).locator('body')).toContainText(/ива ристова/i)
  await expect(drawn(page).locator('body')).not.toContainText(/орце николов/i)

  for (const [field, value] of Object.entries(SCHOOL)) await sidebar.locator(`[data-school-field="${field}"]`).fill(value)
  await expect(drawn(page).locator('body')).toContainText(/јосип броз/i)
  await expect(drawn(page).locator('body')).toContainText('IV-7')
  await expect.poll(() => saved.at(-1), { timeout: 10000 }).toEqual(SCHOOL)

  await sidebar.locator('[data-school-field="klas"]').fill('')
  await expect.poll(() => saved.at(-1), { timeout: 10000 }).toEqual({ ...SCHOOL, klas: '' })
  await page.locator('[data-section-trigger], [data-testid="section-back"]').first().focus()
  await page.keyboard.press('Control+z')
  await expect(sidebar.locator('[data-school-field="klas"]')).toHaveValue('IV-7')
  await expect.poll(() => saved.at(-1), { timeout: 10000 }).toEqual(SCHOOL)
})

test('a guest sees what was entered, and nothing in place of what was not', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await stub(page, { ...SCHOOL, klas: '' })
  await page.goto(`/mk/invitations/prom-ticket?eventId=${EVENT}`)
  await expect(drawn(page).locator('[data-k="school"]')).toHaveText(SCHOOL.school, { timeout: 15000 })
  await expect(drawn(page).locator('[data-k="klas"]')).toBeHidden()
  await expect(drawn(page).locator('body')).not.toContainText(/орце николов/i)
})

test('the design\'s own demo shows an example school, in the language of its address', async ({ page }) => {
  await stub(page)
  await page.goto('/en/invitations/prom-ticket')
  await expect(drawn(page).locator('body')).toContainText(/orce nikolov high school/i, { timeout: 15000 })
})

test('a corporate design has no school fields', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  await stub(page)
  await signIn(page, { userId: '66666666-6666-6666-6666-666666666666', eventId: EVENT, lang: 'mk', roles: ['USER'] })
  await page.goto(`/mk/invitations/corp-assembly?edit=true&eventId=${EVENT}`)
  await expect(page.locator('[data-section-trigger="company"]')).toBeVisible({ timeout: 15000 })
  await expect(page.locator('[data-section-trigger="school"]')).toHaveCount(0)
})
