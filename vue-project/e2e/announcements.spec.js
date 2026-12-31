/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** News to the guests: read before it goes, sent only with a public invitation, repeated only to the ones it missed (AG-102). */
const EVENT = '8924484d-ff82-43f2-b8e2-405813312db9'
const PREVIEW = { open: true, recipients: 5, withEmail: 3, withoutEmail: 1, off: 1, recentlyReminded: 0, failed: 0,
  samples: [{ language: 'mk', guests: 2, subject: 'Внатре сме', html: '<p>Здраво Ана,</p>' }, { language: 'sq', guests: 1, subject: 'Jemi brenda', html: '<p>Përshëndetje Agron,</p>' }] }

async function open(page, path, state, width) {
  await page.setViewportSize({ width, height: 900 })
  await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
  await page.route('**/v1/api/**', (route) => {
    const request = route.request()
    const url = new URL(request.url()).pathname.replace('/v1/api', '')
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
    const ok = (data) => json({ success: true, data })
    if (url.endsWith('/announcements/preview')) { state.asked = request.postDataJSON(); return ok(state.preview || PREVIEW) }
    if (url.endsWith('/announcements/n1/retry')) { state.items[0].outcome.failed = 0; state.items[0].mailsSent = 3; return ok(1) }
    if (url.endsWith('/announcements') && request.method() === 'POST') {
      state.items = [{ id: 'n1', ...request.postDataJSON(), notifiedAt: '2026-12-31T10:00:00Z', mailsSent: 2, outcome: { waiting: 0, failed: 1, skipped: 0 } }]
      return ok(state.items[0])
    }
    if (url.endsWith('/announcements')) return ok(state.items || [])
    if (url === '/public/guest-link/mail-off') { state.off = request.postDataJSON(); return ok(null) }
    if (url === `/events/${EVENT}`) return json({ id: EVENT, name: 'Ана & Марко', status: state.status || 'ACTIVE', lang: 'mk', categoryType: 'WEDDING', date: '2099-06-12', invitation: { invitationUrl: `https://ivyevents.mk/mk/invitations/coastal-breeze?eventId=${EVENT}`, theme: { name: 'coastal-breeze' } } })
    return ok(url === '/events' ? [] : null)
  })
  await signIn(page, { userId: '11111111-1111-1111-1111-111111111111', eventId: EVENT, roles: ['USER'], packages: ['INV_PREMIUM'] })
  await page.goto(path)
}
const fits = (page, width) => page.evaluate(() => document.documentElement.scrollWidth).then((all) => expect(all).toBeLessThanOrEqual(width))
const shot = async (page, name) => { if (process.env.SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }) } }

for (const width of [1280, 360]) {
  test(`an announcement is read in both languages before it is sent (${width})`, async ({ page }) => {
    const state = {}
    await open(page, '/mk/dashboard/events/announcements', state, width)
    await page.getByRole('button', { name: 'Прегледај' }).click()
    await expect(page.getByRole('alert')).toContainText('наслов')
    await page.locator('#announce-title-mk').fill('Внатре сме')
    await page.getByRole('button', { name: /албански/ }).click()
    await page.locator('#announce-title-sq').fill('Jemi brenda')
    await page.getByTestId('announce-urgent').check()
    await shot(page, `announce-${width}`)
    await page.getByRole('button', { name: 'Прегледај' }).click()
    const dialog = page.locator('.ivy-modal')
    await expect(dialog.getByTestId('mail-preview')).toContainText('Ги исклучиле пораките: 1')
    await dialog.getByRole('button', { name: /албански/ }).click()
    await expect(dialog.getByTestId('mail-preview')).toContainText('Jemi brenda')
    expect(state.asked).toMatchObject({ title: 'Внатре сме', titleI18n: { sq: 'Jemi brenda' }, urgent: true })
    await shot(page, `announce-look-${width}`)
    await dialog.getByTestId('announce-publish').click()
    await expect(page.getByTestId('announce-outcome')).toHaveText('Испратени: 2 · Не стигнаа: 1')
    await page.getByTestId('announce-retry').click()
    await expect(page.getByTestId('announce-outcome')).toHaveText('Испратени: 3')
    await fits(page, width)
  })

  test(`without a public invitation it cannot be mailed (${width})`, async ({ page }) => {
    await open(page, '/mk/dashboard/events/announcements', { status: 'DRAFT', preview: { ...PREVIEW, open: false } }, width)
    await expect(page.getByTestId('announce-closed')).toBeVisible()
    await page.locator('#announce-title-mk').fill('Внатре сме')
    await page.getByTestId('announce-urgent').check()
    await page.getByRole('button', { name: 'Прегледај' }).click()
    await expect(page.getByTestId('announce-publish')).toBeDisabled()
  })

  test(`the invitation is shared in a chosen language (${width})`, async ({ page }) => {
    await open(page, '/mk/dashboard/events/invitation-links', {}, width)
    await page.getByTestId('share-language').selectOption('sq')
    await expect(page.locator('.url-text').first()).toContainText('/sq/invitations/')
    await shot(page, `share-how-${width}`)
    await fits(page, width)
  })
}

test('a guest turns the mail off from the link in it', async ({ page }) => {
  const state = {}
  await open(page, '/mk/guest-mail/off?c=abc', state, 360)
  await page.getByTestId('guest-mail-off').click()
  await expect(page.getByText('Нема да добивате пораки по е-пошта за овој настан.')).toBeVisible()
  expect(state.off).toEqual({ code: 'abc' })
})
