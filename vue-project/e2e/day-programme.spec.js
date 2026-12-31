/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** AG-103: the agency's day programme, internal and for guests, and what goes on paper. */
const EVENT = '34343434-3434-3434-3434-343434343434'
const line = (id, title, startsAt, endsAt, more = {}) => ({
  id, title, type: null, startsAt, endsAt, nextDay: false, visibility: 'TEAM', space: null, responsible: null,
  contactPhone: null, vendor: null, preparation: null, note: null, ...more,
})
const DAY = () => [
  line('p-1', 'Доаѓа цветарот', '14:00', '15:00', { vendor: 'Цвеќара Роза', space: 'Градина', responsible: 'Ивана', contactPhone: '070 111 222', preparation: 'Струја до бината', note: 'Не кажувај ѝ на невестата' }),
  line('p-2', 'Проба на бенд', '14:30', '15:30', { space: 'Градина' }),
  line('p-3', '', '18:00', '19:00', { type: 'RECEPTION', visibility: 'PUBLIC', space: 'Голема сала' }),
  line('p-4', 'Торта', '00:30', null, { nextDay: true, visibility: 'PUBLIC' }),
]

async function open(page, state) {
  await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
  await page.route('**/v1/api/**', (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace('/v1/api', '')
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    const base = `/events/${EVENT}/programme`
    if (path === `${base}/times`) {
      const { lines } = request.postDataJSON()
      state.retimed.push(lines)
      if (state.refuse) return json({ success: false, data: { status: 409, errorCode: 'CONFLICT_PROGRAMME_CHANGED', detail: 'x' } }, 409)
      for (const { id, startsAt, endsAt, nextDay } of lines) Object.assign(state.lines.find((one) => one.id === id), { startsAt, endsAt, nextDay })
      return json({ success: true, data: state.lines })
    }
    if (path === base || path.startsWith(`${base}/`)) {
      if (request.method() === 'GET') return json({ success: true, data: state.lines })
      const id = path.slice(base.length + 1)
      if (request.method() === 'DELETE') state.lines = state.lines.filter((one) => one.id !== id)
      else if (id) Object.assign(state.lines.find((one) => one.id === id), request.postDataJSON())
      else state.lines.push({ id: 'p-new', type: null, ...request.postDataJSON() })
      return json({ success: true, data: null })
    }
    const live = `/events/${EVENT}/programme-live`
    if (path.startsWith(live)) {
      const begun = (state.begun ??= {})
      const [id, what] = path.slice(live.length + 1).split('/')
      const body = request.postDataJSON()
      if (what === 'lock') begun[id] = { ...begun[id], locked: body.locked }
      else if (what === 'move') { state.moved = body.lines; for (const { id: key, startsAt, endsAt, nextDay } of body.lines) { const it = state.lines.find((one) => one.id === key); begun[key] = { ...begun[key], planned: it.startsAt }; Object.assign(it, { startsAt, endsAt, nextDay }) } }
      else if (id) {
        if (state.faster) { state.faster = false; begun[id] = { state: 'RUNNING' }; return json({ success: false, data: { status: 409, errorCode: 'CONFLICT_PROGRAMME_CHANGED', detail: 'x' } }, 409) }
        begun[id] = { ...begun[id], state: { START: 'RUNNING', FINISH: 'DONE', PAUSE: 'PAUSED', RESUME: 'RUNNING' }[body.action] }
      }
      const running = begun['p-2']?.state === 'RUNNING' && !state.moved
      return json({ success: true, data: {
        now: '2027-06-12T12:45:00Z',
        lines: state.lines.map((one) => ({ line: one, state: begun[one.id]?.state ?? 'WAITING', plannedStart: begun[one.id]?.planned ?? one.startsAt, plannedEnd: one.endsAt, startedAt: begun[one.id]?.state ? '2027-06-12T12:45:00Z' : null, finishedAt: null, pausedMinutes: 0, late: one.id === 'p-2' && running ? 15 : 0, locked: Boolean(begun[one.id]?.locked) })),
        shift: running ? { lineId: 'p-2', minutes: 15, lines: [{ id: 'p-2', was: '14:30', startsAt: '14:45', endsAt: '15:45', nextDay: false }, { id: 'p-4', was: '00:30', startsAt: '00:45', endsAt: null, nextDay: true }] } : null,
      } })
    }
    const wrongs = `/events/${EVENT}/incidents`
    if (path.startsWith(wrongs)) {
      const board = (state.board ??= { incidents: [], contacts: [] })
      const body = request.postDataJSON()
      if (path === `${wrongs}/contacts`) board.contacts.push({ id: 'c-1', ...body })
      else if (path.endsWith('/close')) Object.assign(board.incidents[0], { closedAt: '2027-06-12T13:00:00Z', solution: body.solution })
      else if (request.method() === 'POST') board.incidents.push({ id: 'i-1', closedAt: null, solution: null, ...body })
      return json({ success: true, data: board })
    }
    if (path.startsWith(`/events/${EVENT}/day-pack`)) {
      if (request.method() === 'POST') { state.version = 2; return route.fulfill({ status: 200, contentType: 'application/pdf', body: '%PDF' }) }
      return json({ success: true, data: [
        { kind: 'COORDINATOR', version: state.version ?? 1, madeAt: '2026-12-31T09:00:00Z', outdated: !state.version },
        { kind: 'RECEPTION', version: null, madeAt: null, outdated: false }, { kind: 'CATERING', version: 1, madeAt: '2026-12-31T09:00:00Z', outdated: false },
      ] })
    }
    if (path.endsWith('/task-board/assignable')) return json({ success: true, data: [{ id: 'u', name: 'Ивана' }] })
    if (path === `/events/${EVENT}`) return json({ id: EVENT, name: 'Ана & Марко', categoryType: 'WEDDING', status: 'ACTIVE', date: '2027-06-12', invitation: { invitationName: 'invitations/coastal-breeze' } })
    if (path === '/events') return json([{ id: EVENT, categoryType: 'WEDDING', status: 'ACTIVE' }])
    return json({ success: true, data: null })
  })
  await signIn(page, { userId: '12121212-1212-1212-1212-121212121212', eventId: EVENT, roles: ['AGENCY'] })
  await page.goto('/mk/dashboard/events/agenda')
  await expect(page.getByTestId('programme-line')).toHaveCount(4)
}
const shot = (page, name) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true })
const row = (page, text) => page.getByTestId('programme-line').filter({ hasText: text })

for (const width of [360, 1280]) {
  test(`the day's papers say which one is out of date, and a new one is taken (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await open(page, { lines: DAY(), retimed: [] })
    const coordinator = page.getByTestId('day-paper').filter({ hasText: 'Координатор' })
    await expect(coordinator).toContainText('верзија 1')
    await expect(coordinator).toContainText('застарена')
    await expect(page.getByTestId('day-paper').filter({ hasText: 'Кетеринг' })).not.toContainText('застарена')
    await page.getByTestId('day-pack').scrollIntoViewIfNeeded()
    await shot(page, `day-pack-${width}`)
    const file = page.waitForEvent('download')
    await page.getByTestId('take-COORDINATOR').click()
    expect((await file).suggestedFilename()).toBe('Координатор.pdf')
    await expect(coordinator).toContainText('верзија 2')
    await expect(coordinator).not.toContainText('застарена')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })
}

test('the internal programme says who and where, and names what collides', async ({ page }) => {
  const state = { lines: DAY(), retimed: [] }
  await open(page, state)
  await expect(row(page, 'Доаѓа цветарот')).toContainText('070 111 222')
  await expect(row(page, 'Торта')).toContainText('по полноќ')
  await expect(page.getByTestId('programme-line').last()).toContainText('Торта')
  await expect(page.getByTestId('programme-overlaps')).toContainText('Просторот „Градина“ е двапати зафатен')
  await shot(page, 'programme')

  await page.getByTestId('line-add').click()
  await page.getByRole('button', { name: 'Зачувај' }).click()
  await expect(page.locator('.ivy-modal [role=alert]')).toHaveText('Внесете име на активноста.')
  await page.locator('#line-title').fill('Фотографирање')
  await page.locator('#line-from').fill('16:00')
  await page.locator('#line-responsible').fill('Маја')
  await shot(page, 'programme-dialog')
  await page.getByRole('button', { name: 'Зачувај' }).click()
  await expect(row(page, 'Фотографирање')).toContainText('Маја')
  await expect(row(page, 'Фотографирање')).toContainText('Само тим')
})

test('the guests’ view and its print hold nothing internal', async ({ page }) => {
  await open(page, { lines: DAY(), retimed: [] })
  const paper = page.getByTestId('programme-print')
  await page.emulateMedia({ media: 'print' })
  await expect(paper).toBeVisible()
  await expect(page.locator('#app')).toBeHidden()
  await expect(paper).toContainText('070 111 222')
  await shot(page, 'programme-print')
  await page.emulateMedia({ media: 'screen' })

  await page.getByTestId('view-guests').click()
  await expect(page.getByTestId('programme-line')).toHaveCount(2)
  await expect(row(page, 'Прием')).toContainText('Голема сала')
  await page.emulateMedia({ media: 'print' })
  await expect(paper.locator('tbody tr')).toHaveCount(2)
  const text = await paper.textContent()
  for (const secret of ['070 111 222', 'невестата', 'Ивана', 'Цвеќара', 'цветарот']) expect(text).not.toContain(secret)
})

test('a new order shows its times before it is confirmed', async ({ page }) => {
  const state = { lines: DAY(), retimed: [] }
  await open(page, state)
  await page.getByTestId('order-start').click()
  await expect(page.getByTestId('order-confirm')).toBeDisabled()
  await row(page, 'Проба на бенд').getByTestId('line-up').click()
  await expect(row(page, 'Проба на бенд').locator('strong')).toHaveText('14:00–15:00')
  await expect(row(page, 'Проба на бенд').locator('s')).toHaveText('14:30–15:30')
  await expect(row(page, 'Доаѓа цветарот').locator('strong')).toHaveText('15:00–16:00')
  await expect(page.getByTestId('programme-overlaps')).toHaveCount(0)
  expect(state.retimed).toHaveLength(0)
  await shot(page, 'programme-order')
  await page.getByTestId('order-confirm').click()
  await expect(page.getByTestId('order-bar')).toHaveCount(0)
  expect(state.retimed[0]).toEqual([
    { id: 'p-2', was: '14:30', startsAt: '14:00', endsAt: '15:00', nextDay: false },
    { id: 'p-1', was: '14:00', startsAt: '15:00', endsAt: '16:00', nextDay: false },
  ])
  await expect(page.getByTestId('programme-line').first()).toContainText('Проба на бенд')

  state.refuse = true
  await page.getByTestId('order-start').click()
  await page.getByTestId('line-down').first().click()
  await page.getByTestId('order-confirm').click()
  await expect(page.getByRole('alert').first()).toContainText('Некој друг ја смени програмата')
  await expect(page.getByTestId('programme-line').first()).toContainText('Проба на бенд')
})

test('it fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 760 })
  await open(page, { lines: DAY(), retimed: [] })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  await shot(page, 'programme-375')
})

for (const width of [360, 1280]) {
  test(`live: a delay moves the rest only after the yes, and the plan stays to be seen (${width})`, async ({ page }) => {
    const state = { lines: DAY(), retimed: [] }
    await page.setViewportSize({ width, height: 900 })
    await open(page, state)
    await page.getByTestId('view-live').click()
    const one = (text) => page.getByTestId('live-line').filter({ hasText: text })
    await one('Прием').getByTestId('live-lock').click()
    await expect(one('Прием').getByTestId('live-lock')).toHaveText('Заклучено')
    await one('Проба на бенд').getByTestId('live-START').click()
    await expect(one('Проба на бенд')).toContainText('Доцни 15 мин.')
    await expect(page.getByTestId('live-shift')).toContainText('14:45')
    await expect(page.getByTestId('live-shift')).not.toContainText('Прием')
    expect(state.moved).toBeUndefined()
    await shot(page, `live-${width}`)
    await page.getByTestId('shift-confirm').click()
    await expect(page.getByTestId('live-shift')).toHaveCount(0)
    await expect(one('Проба на бенд')).toContainText('14:45')
    await expect(one('Проба на бенд').locator('s')).toHaveText('14:30')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })
}

test('live: when somebody was faster, their state is shown', async ({ page }) => {
  await open(page, { lines: DAY(), retimed: [], faster: true })
  await page.getByTestId('view-live').click()
  const flowers = page.getByTestId('live-line').filter({ hasText: 'Доаѓа цветарот' })
  await flowers.getByTestId('live-START').click()
  await expect(page.getByTestId('live-day').getByRole('alert')).toContainText('Некој друг')
  await expect(flowers).toContainText('Во тек')
})

test('a problem is reported, closed with what was done, and an urgent phone dials', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await open(page, { lines: DAY(), retimed: [] })
  await page.getByTestId('view-live').click()
  await page.getByTestId('incident-add').click()
  await page.getByTestId('incident-title').fill('Нема струја')
  await page.getByTestId('incident-urgency').selectOption('URGENT')
  await page.getByTestId('incident-save').click()
  await expect(page.getByTestId('incident')).toContainText('Итно')
  await page.getByTestId('incident-close').click()
  await page.getByTestId('incident-solved').fill('Вклучен агрегат')
  await page.getByTestId('incident-close-confirm').click()
  await expect(page.getByTestId('incident-solution')).toContainText('Вклучен агрегат')
  await page.getByTestId('contact-name').fill('Електричар')
  await page.getByTestId('contact-phone').fill('070 111 222')
  await page.getByTestId('contact-add').click()
  await expect(page.getByTestId('urgent-contact').getByRole('link')).toHaveAttribute('href', 'tel:070111222')
  await shot(page, 'incidents-360')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})
