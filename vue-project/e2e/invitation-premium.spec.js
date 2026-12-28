import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'
import { openSection } from './support/editor.js'

/** TD-18: premium designs come with the two higher packages, and guests always see the saved design. */
const EVENT = '88888888-8888-8888-8888-888888888888'
const json = (body, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })
const PAGE = {
  invitationName: 'satin-bow',
  event: { coupleNames: { bride: 'Елена', groom: 'Давид' }, status: 'ACTIVE', eventCategory: 'WEDDING', startDate: Date.UTC(2099, 5, 12, 15, 30), timezone: 'Europe/Skopje' },
  agenda: [], ourStory: [], weddingDetails: [], ourStoryImages: [], collageImages: [],
}
const TEMPLATES = ['lavender', 'satin-bow', 'tuscany'].map((slug) => ({ id: `t-${slug}`, name: slug, path: `invitations/${slug}`, eventCategory: 'WEDDING', active: true, premium: slug === 'satin-bow' }))
const PACKAGES = [['INV_BASIC', 2999], ['INV_PRO', 4999], ['INV_PREMIUM', 8999]].map(([packageType, price]) => ({ id: packageType, packageType, price, currentPrice: price, currency: 'MKD', name: packageType, features: [] }))

async function stub(page, { data = PAGE, packages = ['INV_BASIC'] } = {}) {
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route('**/v1/api/**', (route) => route.fulfill(json({ success: true, data: null })))
  await page.route('**/public/invitation-templates/category/**', (route) => route.fulfill(json(TEMPLATES)))
  await page.route('**/packages/**', (route) => route.fulfill(json(PACKAGES)))
  await page.route(`**/v1/api/events/${EVENT}/add-ons`, (route) => route.fulfill(json({ packages, onSale: [], owned: [], upgradeCredits: { INV_PRO: 2999, INV_PREMIUM: 2999 } })))
  await page.route('**/public/invitation-page/**', (route) => route.fulfill(json(data)))
}
const shown = (page) => page.getByTestId('animated-invitation')

test('a link with another design opens the saved one, with everything else in the address kept', async ({ page }) => {
  await stub(page)
  await page.goto(`/en/invitations/garden-gate/private?eventId=${EVENT}&g=abc`)
  await expect(page).toHaveURL(`/en/invitations/satin-bow/private?eventId=${EVENT}&g=abc`)
  await expect(shown(page)).toHaveAttribute('data-design', 'satin-bow')
})

test('an event with no saved design, and a design\'s demo, stay on the address\'s design', async ({ page }) => {
  await stub(page, { data: { ...PAGE, invitationName: null } })
  await page.goto(`/en/invitations/garden-gate?eventId=${EVENT}`)
  await expect(shown(page)).toHaveAttribute('data-design', 'garden-gate')
  await page.goto('/en/invitations/lavender')
  await expect(shown(page)).toHaveAttribute('data-design', 'lavender')
})

test.describe('the editor of an invitation published with the basic package', () => {
  test.use({ viewport: { width: 1400, height: 900 } })
  const open = async (page, design) => {
    await signIn(page, { userId: '66666666-6666-6666-6666-666666666666', eventId: EVENT, lang: 'en', roles: ['USER'] })
    await page.goto(`/en/invitations/${design}?edit=true&eventId=${EVENT}`)
    const sidebar = page.locator('aside.edit-sidebar')
    await openSection(sidebar, 'look')
    return sidebar
  }

  test('offers the difference instead of switching to a premium design', async ({ page }) => {
    await stub(page, { data: { ...PAGE, invitationName: 'lavender' } })
    const sidebar = await open(page, 'lavender')
    await sidebar.getByTestId('design-switch-toggle').click()
    await sidebar.locator('[data-design="satin-bow"]').click()
    const offer = sidebar.getByTestId('design-switch-package')
    await expect(offer).toContainText('2000 MKD')
    await expect(offer).toContainText('6000 MKD')
    await expect(shown(page)).toHaveAttribute('data-design', 'lavender')
    await sidebar.locator('[data-design="tuscany"]').click()
    await expect(shown(page)).toHaveAttribute('data-design', 'tuscany')
    await expect(offer).toHaveCount(0)
  })

  test('goes back to the saved design when the server refuses one typed in the address', async ({ page }) => {
    await stub(page, { data: { ...PAGE, invitationName: 'lavender' } })
    await page.route(`**/v1/api/events/full/${EVENT}`, (route) => (route.request().method() === 'PUT' && /satin-bow/.test(route.request().postDataBuffer()?.toString('utf8') || '')
      ? route.fulfill(json({ success: false, message: 'x', data: { status: 422, errorCode: 'BR_DESIGN_NEEDS_HIGHER_PACKAGE', validationErrors: { design: 'satin-bow', packages: 'INV_PRO,INV_PREMIUM' } } }, 422))
      : route.fulfill(json({ success: true, data: { event: { id: EVENT }, eventDetails: [], agendas: [], ourStories: [], ourStoryImages: [] } }))))
    const sidebar = await open(page, 'satin-bow')
    await sidebar.getByTestId('variant-picker').getByRole('button').nth(1).click()
    await expect(sidebar.getByTestId('design-switch-package')).toBeVisible({ timeout: 10000 })
    await expect(shown(page)).toHaveAttribute('data-design', 'lavender')
  })
})
