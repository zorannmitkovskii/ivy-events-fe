import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** US-03: "Share the invitation" says what comes next while there is nothing to share yet. */
const USER = '12121212-1212-1212-1212-121212121212'
const EVENT = '34343434-3434-3434-3434-343434343434'
const json = (body, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })

async function open(page, { status = 'DRAFT', problems = {}, roles = ['USER'], design = 'invitations/coastal-breeze' } = {}) {
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route('**/v1/api/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith(`/events/${EVENT}/publish-problems`)) return route.fulfill(problems ? json({ problems }) : json({}, 500))
    if (path.endsWith(`/events/${EVENT}`)) {
      return route.fulfill(json({
        id: EVENT, name: 'Ана & Марко', categoryType: 'WEDDING', status, date: '2027-06-12', timezone: 'Europe/Skopje',
        invitation: { invitationName: design, invitationUrl: design && `https://ivyevents.mk/mk/${design}?eventId=${EVENT}` },
      }))
    }
    if (path.endsWith('/events')) return route.fulfill(json([{ id: EVENT, categoryType: 'WEDDING', status }]))
    return route.fulfill(json({ success: true, data: null }))
  })
  await page.route('**/public/invitation-templates/category/**', (route) => route.fulfill(json([])))
  await signIn(page, { userId: USER, eventId: EVENT, roles })
  await page.goto('/mk/dashboard/events/invitation-links')
}

test('a draft lists what is missing, each with its way there, then leads to publishing', async ({ page }) => {
  await open(page, { problems: { groomName: 'missing', location: 'missing' } })
  const missing = page.getByTestId('publish-blockers')
  await expect(missing).toContainText('Пред објава пополнете го следново (2)')
  await expect(missing.getByTestId('publish-blocker')).toHaveCount(2)
  await expect(page.locator('.links-grid')).toHaveCount(0)
  await expect(page.getByTestId('publish-cta')).toHaveAttribute('href', /\/mk\/dashboard\/events\/packages$/)
  await missing.locator('[data-field="location"]').getByTestId('publish-blocker-fix').click()
  await expect(page).toHaveURL(new RegExp(`/mk/invitations/coastal-breeze\\?.*eventId=${EVENT}`))
})

for (const problems of [{}, null]) {
  test(`a ${problems ? 'complete draft' : 'draft that could not be checked'} leads straight to publishing`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await open(page, { problems })
    await expect(page.getByTestId('publish-callout').getByTestId('publish-cta')).toBeVisible()
    await expect(page.getByTestId('publish-blockers')).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  })
}

test('an active invitation gives its link and asks for no payment', async ({ page }) => {
  await open(page, { status: 'ACTIVE' })
  await expect(page.locator('.links-grid')).toContainText(`https://ivyevents.mk/mk/invitations/coastal-breeze?eventId=${EVENT}`)
  await expect(page.getByTestId('share-not-yet')).toHaveCount(0)
  await expect(page.getByTestId('publish-cta')).toHaveCount(0)
})

for (const [name, given, text] of [
  ['a payment on its way', { status: 'PENDING' }, 'Плаќањето уште се потврдува'],
  ['no design yet', { design: '' }, 'Прво изберете дизајн'],
  ['agency staff', { roles: ['AGENCY_MEMBER'] }, 'Поканата уште не е објавена'],
  ['an event that is over', { status: 'ARCHIVED' }, 'Настанот веќе не е активен'],
]) {
  test(`${name}: says so, without asking for a payment`, async ({ page }) => {
    await open(page, given)
    await expect(page.getByTestId('share-not-yet')).toContainText(text)
    await expect(page.getByTestId('publish-cta')).toHaveCount(0)
  })
}
