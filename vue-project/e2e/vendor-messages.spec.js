/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** Ready messages: filled in, seen, sent or scheduled, and never with a hole in them (VD-62). */

const ME = { vendorId: 'v-1', slug: 'eho', name: 'Студио Ехо', type: 'PHOTOGRAPHY', capabilities: ['CALENDAR', 'GALLERY'], approvalStatus: 'APPROVED' }
const ALL = ['overview', 'inquiries', 'quotes', 'calendar', 'settings', 'bookings'].map((one) => `vendor:${one}`)
const INQUIRY = { id: 'i-1', organizerName: 'Ана Петрова', contactEmail: 'ana@example.com', source: 'IVY', status: 'SENT', workflowStatus: 'NEW', createdAt: '2026-12-30T10:00:00Z', requirements: 'Фотограф за свадба' }
const OFFER = 'Здраво Ана, понудата „Цел ден“ важи до 20.01.2027.'

async function open(page, width, privileges = ALL) {
  const sent = []
  let waiting = []
  await page.setViewportSize({ width, height: 900 })
  await signIn(page, { userId: '33333333-3333-3333-3333-333333333333', eventId: 'none', roles: privileges === ALL ? ['VENDOR'] : ['VENDOR_MEMBER'], email: 'v@example.com' })
  await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
  await page.route('**/v1/api/**', (route) => {
    const asked = route.request()
    const at = new URL(asked.url()).pathname.replace('/v1/api', '')
    const how = asked.method()
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
    const ok = (data) => json({ success: true, data })
    const body = ['POST', 'PUT'].includes(how) ? asked.postDataJSON() : null
    if (how !== 'GET') sent.push({ how, at, body })
    if (at === '/vendor-portal/me') return json(ME)
    if (at === '/me/privileges') return ok([{ type: 'VENDOR', owner: privileges === ALL, privileges }])
    if (at === '/vendor-portal/bookings' || at === '/vendor-portal/tags') return json([])
    if (at === '/vendor-portal/inbox') return ok([INQUIRY])
    if (at === '/vendor-portal/inbox/page') return ok({ content: [INQUIRY], totalElements: 1, page: 0, size: 50 })
    if (at === '/vendor-portal/message-templates' || how === 'PUT') return ok([{ kind: 'ANSWER', lang: 'mk', body: body?.body ?? 'Здраво {client}', own: !!body }])
    if (at === '/vendor-portal/inbox/i-1/ready-messages') return ok(waiting)
    if (at === '/vendor-portal/inbox/i-1/ready-messages/m-1') { waiting = [{ ...waiting[0], state: 'CANCELLED', because: 'VENDOR' }]; return ok(waiting) }
    if (at.startsWith('/vendor-portal/inbox/i-1/ready-messages/')) {
      const kind = at.split('/').at(-1)
      if (how === 'POST') { waiting = [{ id: 'm-1', kind, body: body.body, sendAt: body.sendAt ?? '2027-01-01T10:00:00Z', state: body.sendAt ? 'SCHEDULED' : 'SENT', because: null, stopped: false }]; return ok(waiting) }
      return ok({ kind, lang: 'mk', body: { ANSWER: 'Здраво Ана, за {service} ќе ви пишеме.', OFFER_EXPIRING: OFFER }[kind] ?? null, missing: [] })
    }
    return ok(at.endsWith('/messages') || at.endsWith('/people') || at.endsWith('/quotes') ? [] : null)
  })
  await page.goto('/mk/vendor/inbox')
  await page.getByTestId('ready-message').locator('summary').click()
  return sent
}
const shot = (page, name) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true })

for (const width of [1280, 390]) {
  test(`a hole stops it, the offer reminder is scheduled and called off (${width})`, async ({ page }) => {
    const sent = await open(page, width)
    const box = page.getByTestId('ready-message')
    await expect(box).toContainText('Нема податок за: Услуга')
    await expect(box.getByTestId('ready-send')).toBeDisabled()
    await box.getByTestId('ready-body').fill('Здраво Ана')
    await box.getByTestId('ready-send').click()
    await expect(box.getByTestId('ready-list')).toContainText('Пратена')

    await box.getByTestId('ready-kind').selectOption('OFFER_EXPIRING')
    await expect(box.getByTestId('ready-body')).toHaveValue(OFFER)
    await box.getByTestId('ready-later').check()
    await box.getByTestId('ready-moment').fill('2027-01-18T10:00')
    await box.getByTestId('ready-send').click()
    await expect(box.getByTestId('ready-list')).toContainText('Ќе се прати')
    await shot(page, `ready-${width}`)
    await box.getByRole('button', { name: 'Откажи' }).click()
    await expect(box.getByTestId('ready-list')).toContainText('Откажана')
    expect(sent.filter((one) => one.how === 'POST' && one.at.includes('ready-messages')).map((one) => !!one.body.sendAt)).toEqual([false, true])
    await box.getByTestId('ready-kind').selectOption('ADVANCE_DUE')
    await expect(box.getByTestId('ready-none')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1)
  })
}

test('the wording is the vendor\'s own; who may not see amounts is not offered those messages', async ({ page, browser }) => {
  const sent = await open(page, 1280)
  await page.getByRole('button', { name: 'Уреди текстови' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByTestId('words-body')).toHaveValue('Здраво {client}')
  await dialog.getByTestId('words-body').press('End')
  await dialog.getByRole('button', { name: 'Датум на настан' }).click()
  await dialog.getByRole('button', { name: 'Зачувај' }).click()
  await expect(dialog.getByRole('status')).toHaveText('Зачувано.')
  expect(sent.at(-1)).toMatchObject({ how: 'PUT', at: '/vendor-portal/message-templates/ANSWER/mk', body: { body: 'Здраво {client}{date}' } })
  await shot(page, 'ready-words')
  const other = await browser.newPage()
  await open(other, 1280, ['vendor:inquiries'])
  await expect(other.getByTestId('ready-kind').locator('option')).toHaveCount(1)
  await expect(other.getByRole('button', { name: 'Уреди текстови' })).toHaveCount(0)
  await other.close()
})
