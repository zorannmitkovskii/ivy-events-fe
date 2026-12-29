import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'
import { openSection } from './support/editor.js'

/**
 * The animated designs: one tap plays the opening and leaves the invitation
 * itself, a reply is sent from inside it, and the couple picks its colouring
 * and its opening in the editor.
 */

const EVENT = '88888888-8888-8888-8888-888888888888'
const json = (body, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })
const PAGE = {
  event: { coupleNames: { bride: 'Елена', groom: 'Давид' }, eventCategory: 'WEDDING', startDate: Date.UTC(2099, 5, 12, 15, 30), timezone: 'Europe/Skopje' },
  agenda: [], ourStory: [], weddingDetails: [], ourStoryImages: [], collageImages: [],
}

async function stub(page) {
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route('**/v1/api/**', (route) => route.fulfill(json({ success: true, data: null })))
  await page.route('**/public/invitation-templates/category/**', (route) => route.fulfill(json([])))
  await page.route('**/public/invitation-page/**', (route) => route.fulfill(json(PAGE)))
}
const intro = (page) => page.getByTestId('animated-intro').locator('iframe')
const pageOf = (page) => page.getByTestId('animated-invitation').locator('iframe').first().contentFrame()

/** One tap in the middle; the opening goes away by itself. */
async function openWithOneTap(page) {
  const ready = intro(page).contentFrame().locator('body')
  await expect(ready).toBeVisible()
  await page.waitForTimeout(1200)
  const { width, height } = page.viewportSize()
  await page.mouse.click(width / 2, height / 2)
  await expect(intro(page)).toHaveCount(0, { timeout: 12000 })
}

test.describe('a guest on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('opens it with one tap; a refused reply keeps the answers, the next one is sent and thanked in place', async ({ page }) => {
    await stub(page)
    const sent = []
    await page.route('**/public/guests', (route) => {
      sent.push(route.request().postDataJSON())
      return route.fulfill(sent.length === 1 ? json({}, 500) : json({ id: 'g-1' }))
    })
    await page.goto(`/mk/invitations/ohrid?eventId=${EVENT}`)
    await openWithOneTap(page)

    const inv = pageOf(page)
    await expect(inv.locator('body')).toContainText('Елена')
    // Nothing of the design's examples in a guest's invitation.
    await expect(inv.locator('[data-sec="story"]').first()).toBeHidden()
    await expect(inv.locator('[data-sec="gallery"]').first()).toBeHidden()
    await expect(inv.locator('body')).not.toContainText('Ресторан покрај Вардар')

    await inv.locator('[data-a="yes"]').click()
    await inv.locator('input[name="name"]').fill('Ана Петрова')
    await inv.locator('input[name="alg0"]').fill('Ореви')
    await inv.locator('form [type=submit]').click()
    await expect(inv.locator('form [role=alert]')).not.toHaveText('')
    await expect(inv.locator('input[name="name"]')).toHaveValue('Ана Петрова')
    await inv.locator('form [type=submit]').click()
    await expect(inv.locator('form.sent')).toHaveCount(1)
    await expect(page).toHaveURL(/\/mk\/invitations\/ohrid/)

    expect(sent).toHaveLength(2)
    expect(sent[1].guests[0]).toMatchObject({ name: 'Ана Петрова', allergies: 'Ореви' })
    expect(sent[1].inviteStatus).toBe('CONFIRMED')
  })

  test('answers the couple\'s own questions', async ({ page }) => {
    await stub(page)
    let sent = null
    await page.route('**/public/invitation-page/**', (route) => route.fulfill(json({
      ...PAGE,
      rsvpConfig: { customQuestions: [
        { id: 'bus', text: 'Ви треба превоз?', options: ['Да', 'Не'] },
        { id: 'song', text: 'Која песна ве крева?', options: [] },
      ] },
    })))
    await page.route('**/public/guests', (route) => {
      sent = route.request().postDataJSON()
      return route.fulfill(json({ id: 'g-1' }))
    })
    await page.goto(`/mk/invitations/ohrid?eventId=${EVENT}`)
    await openWithOneTap(page)

    const inv = pageOf(page)
    await inv.locator('[data-a="yes"]').click()
    await inv.locator('input[name="name"]').fill('Ана Петрова')
    await inv.getByLabel('Ви треба превоз?').selectOption('Да')
    await inv.getByLabel('Која песна ве крева?').fill('Јовано')
    await inv.locator('form [type=submit]').click()
    await expect(inv.locator('form.sent')).toHaveCount(1)
    expect(JSON.stringify(sent)).toContain('{"id":"bus","answer":"Да"},{"id":"song","answer":"Јовано"}')
  })

  test('asks for meals only where the package has them', async ({ page }) => {
    await stub(page)
    let asksMeals = true
    await page.route('**/public/invitation-page/**', (route) => route.fulfill(json({ ...PAGE, rsvpConfig: asksMeals ? {} : { asksMeals } })))
    for (const asked of [true, false]) {
      asksMeals = asked
      await page.goto('about:blank')
      await page.goto(`/mk/invitations/ohrid?eventId=${EVENT}`)
      await expect(pageOf(page).locator('form [type=submit]')).toBeAttached()
      await expect(pageOf(page).locator('select[name="dg0"], input[name="alg0"]')).toHaveCount(asked ? 2 : 0)
    }
  })

  test('is in the language of its address', async ({ page }) => {
    await stub(page)
    await page.goto(`/en/invitations/ohrid?eventId=${EVENT}`)
    await openWithOneTap(page)
    const text = await pageOf(page).locator('body').innerText()
    expect(text.replace(/Елена|Давид/gi, '')).not.toMatch(/[а-ш]{3}/i)
    // The event's own day; the place it has none of is not the example's.
    expect(text).toMatch(/June 12, 2099/i)
    expect(text).not.toMatch(/2027/)
  })
})

test.describe('the editor', () => {
  test.use({ viewport: { width: 1400, height: 900 } })

  test('shows what comes with a larger package instead of colours and music', async ({ page }) => {
    await stub(page)
    await page.route(`**/v1/api/events/${EVENT}/add-ons`, (route) => route.fulfill(json({ data: { packages: ['INV_BASIC'], hasInvitationExtras: false } })))
    await signIn(page, { userId: '66666666-6666-6666-6666-666666666666', eventId: EVENT, lang: 'mk', roles: ['USER'] })
    await page.goto(`/mk/invitations/ohrid?edit=true&eventId=${EVENT}`)
    await openSection(page.locator('aside.edit-sidebar'), 'look')
    await expect(page.getByTestId('colors-locked')).toBeVisible()
    await expect(page.getByTestId('music-locked')).toBeVisible()
    await expect(page.getByTestId('music-picker')).toHaveCount(0)
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT })
  })

  test('has four colourings and the design\'s openings in place of the free colours and fonts', async ({ page }) => {
    await stub(page)
    const saved = []
    await page.route(`**/v1/api/events/full/${EVENT}`, (route) => {
      saved.push(route.request().postDataBuffer()?.toString('utf8') || '')
      return route.fulfill(json({ success: true, data: { event: { id: EVENT }, eventDetails: [], agendas: [], ourStories: [], ourStoryImages: [] } }))
    })
    await signIn(page, { userId: '66666666-6666-6666-6666-666666666666', eventId: EVENT, lang: 'en', roles: ['USER'] })
    await page.goto(`/en/invitations/ohrid?edit=true&eventId=${EVENT}`)
    const sidebar = page.locator('aside.edit-sidebar')
    const invitation = page.getByTestId('animated-invitation')
    await expect(invitation).toHaveAttribute('data-variant', '1')

    await openSection(sidebar, 'look')
    const colours = sidebar.getByTestId('variant-picker').getByRole('button')
    await expect(colours).toHaveCount(4)
    await expect(sidebar.getByText('Fonts', { exact: true })).toHaveCount(0)
    await colours.nth(2).click()
    await expect(invitation).toHaveAttribute('data-variant', '3')
    await expect(page.getByTestId('save-status').first()).toHaveAttribute('data-status', 'synced', { timeout: 10000 })

    await openSection(sidebar, 'entry')
    const openings = sidebar.getByTestId('intro-picker').getByRole('button')
    await expect(openings).toHaveCount(4) // three and "No animation"
    await openings.nth(1).click()
    await expect(intro(page)).toHaveCount(1)
    await expect.poll(() => saved.at(-1), { timeout: 10000 }).toContain('"type":"intro"')
    await openings.last().click()
    await expect(intro(page)).toHaveCount(0)
  })

  test('opens the names when they are clicked in the invitation', async ({ page }) => {
    await stub(page)
    await signIn(page, { userId: '66666666-6666-6666-6666-666666666666', eventId: EVENT, lang: 'en', roles: ['USER'] })
    await page.goto(`/en/invitations/ohrid?edit=true&eventId=${EVENT}`)
    const sidebar = page.locator('aside.edit-sidebar')
    await openSection(sidebar, 'info')
    await sidebar.locator('[data-info-field="brideName"]').fill('Јована')
    await expect(pageOf(page).locator('body')).toContainText('Јована')
  })
})
