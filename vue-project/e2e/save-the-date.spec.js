import process from 'node:process'
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** TD-19: a free "Save the Date", from the form to what a guest sees. STD_SHOTS=<dir> also writes the pictures. */
const USER = '77777777-7777-7777-7777-777777777777'
const EVENT = '99999999-9999-9999-9999-999999999999'
const CODE = 'AbCdEfGhIjKlMnOpQrStUv'
const PHONE = { width: 390, height: 844 }
const DESIGNS = ['kintsugi', 'paper-lace', 'rococo', 'satin-bow', 'magnolia-envelope', 'crystal-curtain']
const COUPLE = {
  mk: { firstName: 'Александра', secondName: 'Константин', city: 'Скопје', message: 'Чувајте го викендот за нас, ќе се играо до зори!' },
  sq: { firstName: 'Arbnora', secondName: 'Dritan', city: 'Tetovë', message: null },
  en: { firstName: 'Alexandra', secondName: 'Christopher', city: 'Ohrid', message: null },
}

const json = (body, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })
const ok = (data) => json({ success: true, message: 'OK', data })
const fail = (status, errorCode) => json({ success: false, message: errorCode, data: { status, errorCode, detail: errorCode } }, status)
const row = (over = {}) => ({
  id: 'p1', code: CODE, design: 'rococo', ...COUPLE.mk, date: '2027-09-18', lang: 'mk', reminders: true,
  blocked: false, open: true, eventId: null, eventStatus: null, ...over,
})

async function start(page, size = PHONE) {
  await page.setViewportSize(size)
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route('**/v1/api/**', (route) => route.fulfill(ok(null)))
  await page.route('**/public/**', (route) => (route.request().resourceType() === 'document' || route.request().url().endsWith('/env.js') ? route.fallback() : route.fulfill(ok(null))))
}
const guest = (page, answer) => page.route('**/public/save-the-dates/*', (route) => route.fulfill(answer))
const invitation = (page) => page.locator('[data-testid="animated-invitation"] > .animated__layer').first().frameLocator('iframe:not(.animated__frame--next)')

/** The tap that opens it, once the closed intro is there; then until nothing of it is left. */
async function openIt(page) {
  const intro = page.getByTestId('animated-intro').locator('iframe')
  await expect(intro).toBeVisible()
  await expect(page.locator('.animated__frame--next')).toHaveCount(0)
  await expect(invitation(page).locator('[data-ivy-note]')).toBeAttached({ timeout: 20_000 })
  const box = await intro.boundingBox()
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect(intro).toHaveCount(0, { timeout: 20_000 })
}

for (const design of DESIGNS) {
  test(`${design}: only the cover, a sentence and the calendar`, async ({ page }) => {
    test.setTimeout(90_000)
    await start(page)
    const lang = { rococo: 'sq', 'crystal-curtain': 'en' }[design] || 'mk'
    await guest(page, ok({ invitationUrl: null, design, ...COUPLE[lang], date: '2027-09-18', lang }))
    const problems = []
    page.on('pageerror', (e) => problems.push(e.message))
    await page.goto(`/${lang}/std/${CODE}`)
    await openIt(page)

    const inside = invitation(page)
    await expect(inside.locator('[data-sec="hero"]')).toContainText(COUPLE[lang].firstName)
    for (const part of ['greet', 'count', 'story', 'program', 'gallery', 'info', 'rsvp']) {
      for (const element of await inside.locator(`[data-sec="${part}"]`).all()) await expect(element).toBeHidden()
    }
    await expect(inside.locator('[data-by]:visible')).toHaveCount(0)
    await expect(inside.locator('[data-made-by]')).toContainText('IvyEvents.mk')
    const calendar = inside.locator('[data-ivy-note] button')
    if (['kintsugi', 'satin-bow'].includes(design)) {
      // The date is told nowhere before it is scratched off.
      await expect(calendar).toHaveCount(0)
      if (process.env.STD_SHOTS) await page.screenshot({ path: `${process.env.STD_SHOTS}/${design}-covered.png` })
      await inside.locator('.ivg-kopce').first().click()
    }
    await expect(calendar).toHaveCount(1)
    if (process.env.STD_SHOTS) {
      await page.waitForTimeout(3500)
      await page.screenshot({ path: `${process.env.STD_SHOTS}/${design}-1.png` })
    }
    await calendar.scrollIntoViewIfNeeded()
    if (process.env.STD_SHOTS) {
      await page.waitForTimeout(1500)
      await page.screenshot({ path: `${process.env.STD_SHOTS}/${design}-2.png` })
    }
    const [file] = await Promise.all([page.waitForEvent('download'), calendar.click()])
    expect(file.suggestedFilename()).toBe('save-the-date.ics')
    const wide = await inside.locator('html').evaluate((el) => el.scrollWidth - el.clientWidth)
    expect(wide).toBeLessThanOrEqual(0)
    expect(problems).toEqual([])
  })
}

test('the link goes on to the invitation once it is out', async ({ page }) => {
  await start(page)
  await guest(page, ok({ invitationUrl: '/mk/about?here=1' }))
  await page.goto(`/mk/std/${CODE}`)
  await page.waitForURL('**/mk/about?here=1')
})

test('a page that is gone says so, and a failed one can be tried again', async ({ page }) => {
  await start(page)
  await guest(page, fail(410, 'SAVE_THE_DATE_GONE'))
  await page.goto(`/mk/std/${CODE}`)
  await expect(page.getByRole('heading')).toHaveText('Оваа страница повеќе не е достапна')
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
  await page.unroute('**/public/save-the-dates/*')
  await guest(page, fail(500, 'INTERNAL_ERROR'))
  await page.reload()
  await expect(page.getByRole('heading')).toHaveText('Страницата не се отвори')
  await guest(page, ok({ design: 'rococo', ...COUPLE.mk, date: '2027-09-18', lang: 'mk' }))
  await page.getByRole('button').click()
  await expect(page.getByTestId('animated-invitation')).toBeVisible()
})

test('without an account: tried, kept, asked for an account, and back to it', async ({ page }) => {
  await start(page)
  await page.goto('/mk')
  await page.getByTestId('std-band').getByRole('link').click()
  await page.waitForURL('**/mk/save-the-date')
  await expect(page.getByTestId('std-preview').getByTestId('animated-invitation')).toBeVisible()

  await page.getByTestId('std-share').click()
  await expect(page.locator('#std-firstName')).toBeFocused()
  await expect(page.locator('#std-firstName')).toHaveAttribute('aria-invalid', 'true')

  await page.getByText('Рококо', { exact: false }).first().click()
  await page.locator('#std-firstName').fill('Ана')
  await page.locator('#std-secondName').fill('Марко')
  await page.locator('#std-date').fill('2027-09-18')
  await page.locator('#std-city').fill('Скопје')
  if (process.env.STD_SHOTS) await page.screenshot({ path: `${process.env.STD_SHOTS}/form-390.png`, fullPage: true })
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
  await page.getByTestId('std-share').click()
  await expect(page.getByTestId('std-account')).toBeVisible()
  await page.getByTestId('std-signup').click()
  await page.waitForURL(/signup/)
  await page.goto('/mk/save-the-date')
  await expect(page.locator('#std-firstName')).toHaveValue('Ана')
})

test('signed in: shared once, changed, made an invitation, deleted', async ({ page }) => {
  await start(page, { width: 1280, height: 900 })
  await signIn(page, { userId: USER, roles: ['USER'] })
  let mine = []
  const sent = []
  await page.route('**/v1/api/save-the-dates**', async (route) => {
    const method = route.request().method()
    if (method === 'GET') return route.fulfill(ok(mine))
    sent.push([method, route.request().url().split('/save-the-dates')[1], route.request().postDataJSON()])
    if (method === 'DELETE') { mine = []; return route.fulfill({ status: 204 }) }
    mine = [row({ ...route.request().postDataJSON(), ...(route.request().url().endsWith('/invitation') ? { ...mine[0], eventId: EVENT, eventStatus: 'DRAFT' } : {}) })]
    return route.fulfill(ok(mine[0]))
  })
  await page.goto('/mk/save-the-date')
  await page.locator('input[value="rococo"]').check()
  await page.locator('#std-firstName').fill('Ана')
  await page.locator('#std-secondName').fill('Марко')
  await page.locator('#std-date').fill('2027-09-18')
  await page.locator('#std-city').fill('Скопје')
  await page.getByTestId('std-share').click()
  await expect(page.getByTestId('std-p1').locator('.std-link')).toHaveValue(new RegExp(`/mk/std/${CODE}$`))
  expect(sent[0]).toMatchObject(['POST', '', { design: 'rococo', firstName: 'Ана', date: '2027-09-18', lang: 'mk', reminders: true }])
  expect(sent[0][2].clientRequestId).toMatch(/^[0-9a-f-]{36}$/)
  expect(await page.evaluate(() => localStorage.getItem('std_draft_v1'))).toBeNull()
  if (process.env.STD_SHOTS) await page.screenshot({ path: `${process.env.STD_SHOTS}/mine-1280.png`, fullPage: true })

  await page.getByTestId('std-edit').click()
  await page.locator('#std-date').fill('2027-09-25')
  await expect(page.getByText('таму ќе го има стариот', { exact: false })).toBeVisible()
  await page.getByTestId('std-share').click()
  await expect(page.getByTestId('std-notice')).toContainText('Линкот остана ист')
  expect(sent[1]).toMatchObject(['PUT', '/p1', { date: '2027-09-25' }])

  await page.getByTestId('std-delete').click()
  await page.getByTestId('std-delete-yes').click()
  await expect(page.getByTestId('std-mine')).toHaveCount(0)
  expect(sent[2][0]).toBe('DELETE')

  mine = [row()]
  await page.reload()
  await page.getByTestId('std-make-invitation').click()
  await page.waitForURL(`**/mk/invitations/rococo?edit=true&eventId=${EVENT}`)
})

test('the reminders are turned off with a button, not by opening the link', async ({ page }) => {
  await start(page)
  let asked = 0
  await page.route('**/public/save-the-dates/mail-off', (route) => { asked += 1; return route.fulfill({ status: 204 }) })
  await page.goto('/sq/std-mail/off?token=abc')
  await expect(page.getByTestId('std-mail-off')).toBeVisible()
  expect(asked).toBe(0)
  await page.getByTestId('std-mail-off').click()
  await expect(page.getByText('Nuk do të merrni më kujtesa', { exact: false })).toBeVisible()
  expect(asked).toBe(1)
})

test('the dashboard shows the page, also before the first event, and edits it where it was made', async ({ page }) => {
  await start(page, { width: 1280, height: 900 })
  await signIn(page, { userId: USER, roles: ['USER'] })
  let mine = [row()]
  await page.route('**/v1/api/save-the-dates**', (route) => {
    if (route.request().method() === 'DELETE') { mine = []; return route.fulfill({ status: 204 }) }
    return route.fulfill(ok(mine))
  })
  await page.goto('/mk/dashboard/events/overview')
  const card = page.getByTestId('std-overview')
  await expect(card.locator('.std-link')).toHaveValue(new RegExp(`/mk/std/${CODE}$`))
  if (process.env.STD_SHOTS) await page.screenshot({ path: `${process.env.STD_SHOTS}/overview-1280.png`, fullPage: true })
  await page.getByTestId('std-edit').click()
  await page.waitForURL('**/mk/save-the-date?edit=p1')
  await expect(page.locator('#std-firstName')).toHaveValue('Александра')

  await page.goto('/mk/dashboard/events/overview')
  await page.getByTestId('std-delete').click()
  await page.getByTestId('std-delete-yes').click()
  await expect(card).toHaveCount(0)
})
