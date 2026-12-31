import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { tapOpening } from './support/opening.js'

/** US-08: on a phone, without an account, a guest is told why a link or the replies are closed and what to do. */
const mk = JSON.parse(readFileSync(new URL('../src/i18n/locales/mk.json', import.meta.url), 'utf8')).invitation
const EVENT = '8924484d-ff82-43f2-b8e2-405813312db9'
const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10)

async function openInvitation(page, { design = 'coastal-breeze', date = day(60), deadline = '', link = null } = {}) {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  const sent = []
  const json = (body, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })
  await page.route('**/v1/api/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/guest-link/open')) return route.fulfill(json({ success: false, message: 'x' }, link))
    return route.fulfill(json({ success: true, data: null }))
  })
  await page.route('**/public/guests', (route) => {
    sent.push(route.request().postDataJSON())
    return route.fulfill(json({ received: true }))
  })
  await page.route('**/public/invitation-page/**', (route) => route.fulfill(json({
    event: { id: EVENT, status: 'ACTIVE', rsvpOpen: true, date, timezone: 'Europe/Skopje', eventCategory: 'WEDDING', coupleNames: { brideName: 'Ана', groomName: 'Марко' } },
    invitationName: design, rsvpConfig: { deadline }, sectionVisibility: { entry: false },
  })))
  await page.goto(`/mk/invitations/${design}?eventId=${EVENT}${link ? '&g=AbCdEfGhIjKlMnOpQrStUv' : ''}`)
  return sent
}

test('a withdrawn link says so and the guest still answers by name: two adults and a child', async ({ page }) => {
  const sent = await openInvitation(page, { link: 403 })
  await tapOpening(page)
  const form = page.locator('form.form')
  await expect(page.getByTestId('rsvp-notice')).toHaveText(mk.linkRefusedOpen)
  await form.locator('label.radio-card', { has: page.locator('input[value="accept"]') }).click()
  for (const [i, name] of ['Ана Петрова', 'Марко Петров', 'Миа Петрова'].entries()) {
    if (i) await form.locator('.add-guest-btn').click()
    await form.locator('.guest-card').nth(i).locator('input[type=text]').first().fill(name)
  }
  await form.locator('.guest-card').nth(2).locator('.toggle-row').click()
  await form.locator('button.submit-btn').click()
  await expect(page).toHaveURL(/rsvp-success/)
  expect(sent).toHaveLength(1)
  expect(sent[0].guests.map((g) => g.isChild)).toEqual([false, false, true])
})

for (const [name, options, text, closed] of [
  ['a link that could not be read asks for a reload, not for a second reply', { link: 500 }, mk.linkFailed, true],
  ['after the deadline the reply is taken, with a word to the hosts', { deadline: day(-3) }, mk.rsvpLate, false],
  ['after the celebration no reply is taken', { date: day(-3) }, mk.rsvpOver, true],
]) {
  test(name, async ({ page }) => {
    await openInvitation(page, options)
    await expect(page.locator('.rsvp-form [role=status]')).toHaveText(text)
    const submit = page.locator('button.submit-btn')
    await (closed ? expect(submit).toBeDisabled() : expect(submit).toBeEnabled())
  })
}

test('an animated invitation says the same', async ({ page }) => {
  await openInvitation(page, { design: 'agate', date: day(-3) })
  const inside = page.frameLocator('iframe.animated__frame').first()
  await expect(inside.locator('[data-pk-notice]')).toHaveText(mk.rsvpOver)
  await expect(inside.locator('form [type=submit]')).toBeDisabled()
})
