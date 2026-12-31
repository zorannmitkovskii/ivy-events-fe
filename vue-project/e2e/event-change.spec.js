/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

const EVENT = '7b0e2c10-0000-4000-8000-000000000048'
const day = (days) => {
  const date = new Date(Date.now() + days * 86400000)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
const typed = (iso) => iso.split('-').reverse().join('/')

function impact(to, extra = {}) {
  return {
    date: day(100), cancelledAt: null, cancellationReason: null,
    tasks: [
      { id: 't1', title: 'Резервирај сала', date: `${day(40)}T12:00:00`, relative: true, movedTo: to ? `${day(70)}T12:00:00` : null },
      { id: 't2', title: 'Одбери торта', date: `${day(80)}T12:00:00`, relative: true, movedTo: to ? `${day(110)}T12:00:00` : null },
      { id: 't3', title: 'Состанок со нотар', date: `${day(20)}T12:00:00`, relative: false, movedTo: null },
    ],
    replyDeadline: { date: `${day(80)}T21:59:59`, movedTo: to ? `${day(110)}T21:59:59` : null },
    menuDeadline: null,
    bookings: [{ id: 'b1', vendor: 'Фото Студио', startsAt: `${day(100)}T10:00:00Z`, status: 'CONFIRMED' }],
    payments: [{ bookingId: 'b1', vendor: 'Фото Студио', label: 'Капар', dueDate: day(10), remaining: 60 }],
    messages: [{ id: 'm1', title: 'Автобусот тргнува', sendAt: `${day(100)}T14:00:00Z` }],
    remindersWaiting: 2, invitationPublic: true, ...extra,
  }
}

async function open(page, sent) {
  await signIn(page, { userId: '7b0e2c10-0000-4000-8000-000000000001', eventId: EVENT })
  await page.route('**/v1/api/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const ok = (data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data }) })
    if (url.pathname.includes(`/events/${EVENT}/change`)) {
      if (request.method() === 'GET') return ok(impact(url.searchParams.get('to')))
      const body = request.postDataJSON()
      sent.push([url.pathname.split('/').pop(), body])
      if (url.pathname.endsWith('/postpone')) return ok(impact(null, { date: body.to }))
      if (url.pathname.endsWith('/cancel')) return ok(impact(null, { cancelledAt: new Date().toISOString(), cancellationReason: body.reason }))
      return ok(impact(null))
    }
    if (url.pathname.endsWith(`/events/${EVENT}`)) {
      if (request.method() !== 'GET') { sent.push(['save', request.postDataJSON()]); return ok({}) }
      return ok({ id: EVENT, name: 'Марија и Филип', date: day(100), categoryType: 'WEDDING', status: 'ACTIVE', lang: 'mk' })
    }
    return ok([])
  })
  await page.goto('/mk/dashboard/events/settings')
  await expect(page.getByTestId('event-change')).toBeVisible()
}

for (const width of [390, 1280]) {
  test(`another date shows what follows it and moves only what is ticked, ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 860 })
    const sent = []
    await open(page, sent)
    await page.getByTestId('event-postpone').click()
    const dialog = page.locator('.ivy-modal')
    await expect(dialog.getByTestId('postpone-save')).toBeDisabled()
    await dialog.getByLabel('Нов датум').fill(typed(day(130)))
    await dialog.getByLabel('Нов датум').blur()
    await expect(dialog.getByTestId('postpone-relative')).toContainText('Задачи: 2 од 2')
    await expect(dialog.getByTestId('postpone-fixed')).toContainText('Состанок со нотар')
    await expect(dialog.getByTestId('impact-bookings')).toContainText('Фото Студио')
    await expect(dialog.getByTestId('impact-messages')).toContainText('Автобусот тргнува')
    await expect(dialog.getByTestId('postpone-fixed')).not.toContainText(/[A-Z][a-z]+ \d/)
    await dialog.getByText('Прикажи ги задачите').click()
    await dialog.getByLabel(/Одбери торта/).uncheck()
    await dialog.getByTestId('move-reply').uncheck()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/postpone-${width}.png` })
    await dialog.getByTestId('postpone-save').click()
    await expect(dialog).toBeHidden()
    expect(sent).toEqual([['postpone', { from: day(100), to: day(130), tasks: ['t1'], moveReplyDeadline: false, moveMenuDeadline: false }]])
  })
}

test('another date typed on the settings form is shown first, and the rest is saved after it', async ({ page }) => {
  const sent = []
  await open(page, sent)
  await page.locator('#s-name').fill('Марија & Филип')
  const date = page.getByTestId('settings-event-details').locator('.date-input-wrap input[type=text]')
  await date.fill(typed(day(130)))
  await date.blur()
  await page.getByRole('button', { name: 'Зачувај', exact: false }).first().click()
  await expect(page.locator('.ivy-modal')).toBeVisible()
  expect(sent).toEqual([])
  await page.getByTestId('postpone-save').click()
  await expect.poll(() => sent.map(([what]) => what)).toEqual(['postpone', 'save'])
  expect(sent[1][1]).toMatchObject({ name: 'Марија & Филип', date: day(130) })
})

test('calling off asks for a clear yes, says what stays, and can be taken back', async ({ page }) => {
  const sent = []
  await open(page, sent)
  await page.getByTestId('event-cancel').click()
  const dialog = page.locator('.ivy-modal')
  await expect(dialog).toContainText('Гостите, договорите, резервациите и уплатите остануваат зачувани')
  await expect(dialog).toContainText('Никому не испраќаме порака')
  await expect(dialog.getByTestId('impact-messages')).not.toContainText(/[A-Z][a-z]+ \d/)
  await expect(dialog.getByTestId('cancel-save')).toBeDisabled()
  await dialog.getByLabel(/Причина/).fill('Болест')
  await dialog.getByTestId('cancel-sure').check()
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/cancel-event.png` })
  await dialog.getByTestId('cancel-save').click()
  await expect(page.getByTestId('event-cancelled')).toBeVisible()
  expect(sent).toEqual([['cancel', { reason: 'Болест' }]])
  await page.getByTestId('event-reinstate').click()
  await page.getByTestId('confirm-ok').click()
  await expect(page.getByTestId('event-postpone')).toBeVisible()
})
