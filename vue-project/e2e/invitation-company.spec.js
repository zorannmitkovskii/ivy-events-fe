import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'
import { openSection } from './support/editor.js'

/**
 * A corporate invitation's company, kind of event, tagline and speakers: typed
 * in the editor, saved with the event, undone like any other change, and drawn
 * for the guests. What is empty is left out; the example company is on the
 * design's own demo only.
 */

const EVENT = '88888888-8888-8888-8888-888888888888'
const json = (body, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })
const PAGE = {
  event: { coupleNames: { bride: 'Форум 2099' }, eventCategory: 'CORPORATE', startDate: Date.UTC(2099, 5, 12, 7, 30), timezone: 'Europe/Skopje' },
  agenda: [], ourStory: [], weddingDetails: [], ourStoryImages: [], collageImages: [],
}
const COMPANY = { company: 'Пелистер Софт', kind: 'Семинар', tagline: 'Два часа за безбедност', speakers: [{ name: 'Ивана Ристова', role: 'Инженер', text: 'Како да почнеме' }] }

async function stub(page, companyInfo = null) {
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route('**/v1/api/**', (route) => route.fulfill(json({ success: true, data: null })))
  await page.route('**/public/invitation-templates/category/**', (route) => route.fulfill(json([])))
  await page.route('**/public/invitation-page/**', (route) => route.fulfill(json({ ...PAGE, companyInfo })))
}

/** The editor of an existing event; what each save sent is in the returned list. */
async function openEditor(page) {
  const saved = []
  await page.route(`**/v1/api/events/full/${EVENT}`, (route) => {
    const body = route.request().postDataBuffer()?.toString('utf8') || ''
    saved.push(JSON.parse(body.slice(body.indexOf('{'), body.lastIndexOf('}') + 1)).companyInfo)
    return route.fulfill(json({ success: true, data: { event: { id: EVENT }, eventDetails: [], agendas: [], ourStories: [], ourStoryImages: [] } }))
  })
  await signIn(page, { userId: '66666666-6666-6666-6666-666666666666', eventId: EVENT, lang: 'mk', roles: ['USER'] })
  await page.goto(`/mk/invitations/corp-assembly?edit=true&eventId=${EVENT}`)
  return saved
}

const drawn = (page) => page.getByTestId('animated-invitation').locator('iframe').first().contentFrame()
const speakersPart = (page) => drawn(page).locator('[data-sec="speakers"]').first()

test('typed in the editor: on the invitation at once, saved, undone and cleared', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  await stub(page)
  const saved = await openEditor(page)
  const sidebar = page.locator('aside.edit-sidebar')
  await openSection(sidebar, 'company')
  await expect(drawn(page).locator('body')).toContainText(/форум 2099/i)
  await expect(drawn(page).locator('body')).not.toContainText(/вардар тек/i)

  await sidebar.locator('[data-company-field="company"]').fill(COMPANY.company)
  await sidebar.locator('[data-company-field="kind"]').fill(COMPANY.kind)
  await sidebar.locator('[data-company-field="tagline"]').fill(COMPANY.tagline)
  await sidebar.getByTestId('speaker-add').click()
  await expect(sidebar.locator('[data-speaker-field="name"]')).toBeFocused()
  await page.keyboard.type(COMPANY.speakers[0].name)
  await sidebar.locator('[data-speaker-field="role"]').fill(COMPANY.speakers[0].role)
  await sidebar.locator('[data-speaker-field="text"]').fill(COMPANY.speakers[0].text)

  await expect(drawn(page).locator('body')).toContainText(/пелистер софт/i)
  await expect(speakersPart(page)).toContainText(/ивана ристова/i)
  await expect.poll(() => saved.at(-1), { timeout: 10000 }).toEqual(COMPANY)

  // From the invitation (once its opening is over) back to its fields.
  await openSection(sidebar, 'rsvp')
  const intro = page.getByTestId('animated-intro').locator('iframe')
  await intro.click()
  await expect(intro).toHaveCount(0, { timeout: 12000 })
  await speakersPart(page).click()
  await expect(sidebar.getByTestId('company-panel')).toBeVisible()

  await sidebar.getByTestId('speaker-remove').click()
  await expect.poll(() => saved.at(-1), { timeout: 10000 }).toEqual({ ...COMPANY, speakers: [] })
  await page.locator('[data-section-trigger], [data-testid="section-back"]').first().focus()
  await page.keyboard.press('Control+z')
  await expect(sidebar.locator('[data-speaker-field="name"]')).toHaveValue('Ивана Ристова')
  await expect.poll(() => saved.at(-1), { timeout: 10000 }).toEqual(COMPANY)
})

test('a guest sees what was entered, and nothing in place of what was not', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await stub(page, COMPANY)
  await page.goto(`/mk/invitations/corp-assembly?eventId=${EVENT}`)
  await expect(drawn(page).locator('body')).toContainText(/пелистер софт/i, { timeout: 15000 })
  await expect(speakersPart(page)).toContainText(/ивана ристова/i)

  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await stub(page, null)
  await page.reload()
  await expect(drawn(page).locator('body')).toContainText(/форум 2099/i)
  await expect(drawn(page).locator('body')).not.toContainText(/пелистер софт|вардар тек/i)
  await expect(drawn(page).locator('[data-sec="speakers"]:visible')).toHaveCount(0)
})

test('the design\'s own demo shows an example company, in the language of its address', async ({ page }) => {
  await stub(page)
  await page.goto('/en/invitations/corp-assembly')
  await expect(drawn(page).locator('body')).toContainText(/vardar tech/i)
  await expect(speakersPart(page)).toContainText(/marko ilievski/i)
})

test('a wedding design has no company fields', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  await stub(page)
  await openEditor(page)
  await page.goto(`/mk/invitations/ohrid?edit=true&eventId=${EVENT}`)
  await expect(page.locator('[data-section-trigger="info"]')).toBeVisible()
  await expect(page.locator('[data-section-trigger="company"]')).toHaveCount(0)
})

test('a new corporate event: chosen, a title instead of a couple, its own designs, saved as corporate', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  await stub(page)
  await page.addInitScript(() => localStorage.setItem('lang', 'mk'))
  const card = (category, order) => ({ category, order, available: true, featured: order === 1, tint: '', sample: { mk: category }, types: [category] })
  await page.route('**/v1/api/public/event-categories', (route) => route.fulfill(json({ success: true, data: [card('WEDDING', 1), card('CORPORATE', 2)] })))
  const asked = []
  await page.route('**/public/invitation-templates/category/**', (route) => {
    asked.push(route.request().url().split('/').pop())
    return route.fulfill(json([{ id: 'c1', name: 'Assembly', path: 'invitations/corp-assembly', active: true }]))
  })

  await page.goto('/mk/event-category')
  await page.locator('#category-picker button.cat').nth(1).click()
  await page.getByRole('button', { name: 'Следно' }).click()
  await expect(page).toHaveURL(/event-basics/)
  await expect(page.locator('input[type="text"]').first()).toBeVisible()
  await expect(page.getByLabel(/невеста/i)).toHaveCount(0)
  await page.getByLabel(/наслов/i).first().fill('Форум 2099')
  await page.locator('input[type="date"]').fill('2099-06-12')
  await page.locator('input[type="time"]').fill('09:30')
  const venue = page.getByLabel('Место', { exact: true })
  await venue.fill('Конгресен центар')
  await venue.press('Enter')
  await expect(page).toHaveURL(/event-invitations/)
  expect(asked).toContain('CORPORATE')
  await page.getByTestId('invitation-card-use').first().click()
  await expect(page).toHaveURL(/corp-assembly/)

  const sidebar = page.locator('aside.edit-sidebar')
  await openSection(sidebar, 'company')
  await sidebar.locator('[data-company-field="company"]').fill('Пелистер Софт')
  await expect(drawn(page).locator('body')).toContainText(/форум 2099/i)
  const draft = () => page.evaluate(() => JSON.parse(localStorage.getItem('invitation_draft_v1') || '{}').fullPayload)
  await expect.poll(async () => (await draft())?.companyInfo?.company, { timeout: 10000 }).toBe('Пелистер Софт')
  expect(await draft()).toMatchObject({ categoryType: 'CORPORATE', name: 'Форум 2099', groomName: '' })
})
