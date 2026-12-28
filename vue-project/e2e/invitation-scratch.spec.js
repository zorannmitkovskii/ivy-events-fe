import { test, expect } from '@playwright/test'
import { openSection } from './support/editor.js'

/** TD-18 §7 — the date guests scratch off; and guests added one by one in the reply. */

const ID = '11111111-1111-4111-8111-111111111111'
const DESIGN = 'kintsugi'
const json = (data) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(data) })
const page1 = (page) => page.locator('[data-testid="animated-invitation"] iframe').first().contentFrame()
const field = (page) => page1(page).locator('canvas.ivg-pole')
const count = (page) => page1(page).locator('[data-sec="count"]').first()
const seen = (page) => page.evaluate((id) => localStorage.getItem(`ivy_date_seen_${id}`), ID)

async function guest(page, theme = { scratchDate: true }, { opened = true } = {}) {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(([id, open]) => {
    localStorage.setItem('cookie_consent', 'rejected')
    if (open) localStorage.setItem(`ivy_entry_seen_${id}`, '1')
  }, [ID, opened])
  await page.route('**/v1/api/**', (r) => r.fulfill(json(null)))
  await page.route('**/public/**', (r) => r.fulfill(json(null)))
  await page.route('**/public/invitation-page/**', (r) => r.fulfill(json({
    event: { id: ID, status: 'ACTIVE', date: '2099-06-24', startDate: '2099-06-24T16:00:00+02:00', timezone: 'Europe/Skopje', coupleNames: { bride: 'Елена', groom: 'Игор' } },
    invitationName: DESIGN, entry: { type: 'intro', design: 'w2-kintsugi' }, theme,
  })))
  await page.goto(`/mk/invitations/${DESIGN}?eventId=${ID}`)
}

async function scratchOff(page) {
  await page.waitForTimeout(1500)
  const b = await field(page).boundingBox()
  await page.mouse.move(b.x + 4, b.y + b.height * 0.3)
  await page.mouse.down()
  for (const [i, part] of [0.3, 0.55, 0.8].entries()) {
    await page.mouse.move(b.x + (i % 2 ? b.width - 4 : 4), b.y + b.height * part, { steps: 4 })
    await page.mouse.move(b.x + (i % 2 ? 4 : b.width - 4), b.y + b.height * part, { steps: 20 })
  }
  await page.mouse.up()
}

test('a guest scratches the date off; the next visit shows it at once', async ({ page }) => {
  await guest(page)
  await expect(field(page)).toBeVisible()
  await expect(count(page)).toHaveClass(/ivg-sec/)
  await expect(count(page).getByRole('button', { name: 'Прво откријте го датумот' })).toBeVisible()
  expect(await seen(page)).toBeNull()

  await scratchOff(page)
  await expect(field(page)).toHaveCount(0)
  await expect(count(page)).not.toHaveClass(/ivg-sec/)
  await expect(page1(page).getByRole('status').filter({ hasText: '2099' })).toBeAttached()
  await expect.poll(() => seen(page)).toBe('1')

  await page.reload()
  await expect(page1(page).locator('[data-made-by]')).toBeAttached()
  await expect(field(page)).toHaveCount(0)
  await expect(count(page)).not.toHaveClass(/ivg-sec/)
})

test('without scratching: the button shows the date, from the keyboard too', async ({ page }) => {
  await guest(page)
  const show = page1(page).getByRole('button', { name: 'Прикажи датум' })
  await expect(show).toBeVisible()
  await show.focus()
  await page.keyboard.press('Enter')
  await expect(field(page)).toHaveCount(0)
  await expect(count(page)).not.toHaveClass(/ivg-sec/)
})

test('the opening does not tell the date', async ({ page }) => {
  await guest(page, { scratchDate: true }, { opened: false })
  const intro = page.getByTestId('animated-intro').locator('iframe').contentFrame()
  await expect(intro.locator('body')).toContainText('Елена')
  await expect(intro.locator('body')).not.toContainText(/2099|24 јуни/)
})

test('switched off: nothing is downloaded and the date is there', async ({ page }) => {
  const asked = []
  page.on('request', (r) => { if (/grebi/.test(r.url())) asked.push(r.url()) })
  await guest(page, { scratchDate: null })
  await expect(page1(page).locator('[data-made-by]')).toBeAttached()
  await expect(field(page)).toHaveCount(0)
  expect(asked).toEqual([])
})

test('the couple switches it on at the date: kept in the draft, undone', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  await page.addInitScript(() => {
    localStorage.setItem('cookie_consent', 'rejected')
    if (!localStorage.getItem('onboarding_state_v1')) localStorage.setItem('onboarding_state_v1', JSON.stringify({ selectedCategory: 'WEDDING', eventDetails: { date: '2099-06-24', time: '16:00' } }))
  })
  await page.route('**/v1/api/**', (r) => r.fulfill(json({ success: true, data: null })))
  await page.goto(`/mk/invitations/${DESIGN}?edit=true&new=1`)
  const sidebar = page.locator('aside.edit-sidebar')
  await openSection(sidebar, 'info')
  const box = sidebar.getByTestId('scratch-date')
  await expect(box).not.toBeChecked()
  await expect(field(page)).toHaveCount(0)
  await box.check()
  await expect(field(page)).toBeVisible()

  await expect.poll(() => page.evaluate(() => JSON.stringify(Object.values(localStorage)))).toContain('scratchDate')
  await page.reload()
  await openSection(sidebar, 'info')
  await expect(box).toBeChecked()
  await box.uncheck()
  await expect(field(page)).toHaveCount(0)
  await page.waitForTimeout(800)
  await box.blur()
  await page.keyboard.press('Control+z')
  await expect(box).toBeChecked()
})

test('guests are added one by one, removed, and none goes without a name', async ({ page }) => {
  const sent = []
  await guest(page, {})
  await page.route('**/public/guests', (r) => { sent.push(r.request().postDataJSON()); return r.fulfill(json({})) })
  const inv = page1(page)
  await inv.locator('[data-a="yes"]').click()
  await inv.locator('[name="name"]').fill('Ана Петрова')
  const add = inv.getByRole('button', { name: 'Додади гостин' })
  await add.click()
  await expect(inv.locator('[name="n1"]')).toBeFocused()
  await inv.locator('[name="n1"]').fill('Прв Гостин')
  await add.click()
  await expect(inv.locator('.pk-guest')).toHaveCount(2)
  await inv.locator('.pk-del').first().click()
  await expect(inv.locator('.pk-guest')).toHaveCount(1)
  await inv.locator('[type="submit"]').click()
  await expect(inv.getByText('Напишете го името на гостинот или отстранете го.')).toBeVisible()
  expect(sent).toHaveLength(0)

  await inv.locator('.pk-guest [name^="n"]').fill('Марко Илиев')
  await inv.locator('[type="submit"]').click()
  await expect.poll(() => sent.length).toBe(1)
  expect(JSON.stringify(sent[0])).toContain('Ана Петрова')
  expect(JSON.stringify(sent[0])).toContain('Марко Илиев')
  expect(JSON.stringify(sent[0])).not.toContain('Прв Гостин')
})
