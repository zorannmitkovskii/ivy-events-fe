/* global process, Buffer */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** Guests, papers and concepts between an agency and its client (AG-79, AG-80, AG-81), and the client's own page on a phone (AG-82). */
const USER = '11111111-1111-1111-1111-111111111111'
const EVENT = '22222222-2222-2222-2222-222222222222'
const ANA = { name: 'Ана Петровска', status: 'INVITED', tableId: null, table: null }
const CONCEPT = { collectionId: 'c-1', name: 'Рустик', description: 'Дрво и маслинки', pieces: [{ imageUrl: null, colour: '#556b2f', link: 'https://example.com/a', note: 'Маслинки' }, { imageUrl: null, colour: null, link: 'javascript:alert(1)', note: 'Свеќи' }] }

async function prepare(page, width, answer) {
  await page.setViewportSize({ width, height: 900 })
  await page.route('**/v1/api/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname.replace('/v1/api', '')
    const own = answer(path, request.method(), request, url)
    if (Number.isInteger(own?.status)) return route.fulfill({ contentType: 'application/json', ...own })
    const raw = path === '/events/workspace' || path.endsWith('/event-tables')
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(raw ? [] : { success: true, data: own ?? null }) })
  })
  await page.addInitScript(() => {
    localStorage.setItem('cookie_consent', 'declined')
    localStorage.setItem('cookie_consent_version', '2')
  })
}
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
const shot = (page, name) => (process.env.SHOTS ? page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }) : null)

for (const width of [360, 1280]) {
  test(`a client opens a paper, suggests a change and confirms a new version (${width})`, async ({ page }) => {
    let level = 'DECIDE'
    let wish
    const changes = []
    const approval = { id: 'a-2', kind: 'CONCEPT', version: 2, title: 'Рустик', note: null, dueDate: null, status: 'PENDING', open: true, answeredAt: null, comment: null, content: CONCEPT }
    const view = () => ({
      id: 's-1', title: 'Свадба на Мира', date: '2027-06-12', cancelled: false, level, until: null, organizer: 'Ана', agency: { name: 'Бела', phone: '070 111 222', email: null, website: null },
      tasks: [], documents: [], offers: [], approvals: [approval],
      files: [{ id: 'v-1', category: 'VENUE', title: 'План на сала', version: 1, fileName: 'plan.pdf', openUntil: '2027-06-01' }],
      guests: { counts: { confirmed: 1, waiting: 1, declined: 0, total: 2 }, tables: [{ id: 't-1', title: 'Маса 1', free: 3 }], changes,
        list: [{ id: 'g-1', group: null, people: 1, ...ANA }, { id: 'g-2', name: 'Иво', group: 'Семејство Иви', people: 1, status: 'CONFIRMED', tableId: 't-1', table: 'Маса 1' }] },
    })
    await prepare(page, width, (path, method, request) => {
      if (path === '/client-spaces') return [{ id: 's-1', title: 'Свадба на Мира', date: null, agency: 'Бела' }]
      if (path === '/client-spaces/s-1/files/v-1') return { status: 200, contentType: 'application/pdf', body: Buffer.from('x') }
      if (path === '/client-spaces/s-1/guests/g-1/changes') {
        wish = request.postDataJSON()
        changes.splice(0, 1, { id: 'w-1', guestId: 'g-1', before: ANA, after: { ...wish, table: 'Маса 1' }, note: null, status: 'WAITING', answer: null })
        return view()
      }
      if (path === '/client-spaces/s-1/approvals/a-2/decision') { Object.assign(approval, { status: 'APPROVED', open: false, answeredAt: '2026-12-31T10:00:00Z' }); return view() }
      return path === '/client-spaces/s-1' ? view() : null
    })
    await signIn(page, { userId: USER, eventId: 'none', roles: ['USER'] })
    await page.goto('/mk/shared/s-1')

    const download = page.waitForEvent('download')
    await page.getByTestId('space-files').getByRole('button', { name: 'plan.pdf' }).click()
    expect((await download).suggestedFilename()).toBe('plan.pdf')

    await expect(page.getByRole('link', { name: /example.com/ })).toHaveAttribute('href', 'https://example.com/a')
    await expect(page.locator('a[href^="javascript"]')).toHaveCount(0)

    const guests = page.getByTestId('space-guests')
    await guests.getByRole('button', { name: 'Предложи измена: Ана Петровска' }).click()
    await expect(page.getByTestId('guest-send')).toBeDisabled()
    await guests.getByLabel('Доаѓање').selectOption('CONFIRMED')
    await guests.locator('form select').nth(1).selectOption('t-1')
    await shot(page, `client-guests-${width}`)
    expect(await fits(page)).toBe(true)
    await page.getByTestId('guest-send').click()
    await expect(page.getByTestId('guest-change')).toContainText('Чека агенцијата')
    await expect(page.getByTestId('guest-form')).toHaveCount(0)
    expect(wish).toEqual({ name: 'Ана Петровска', status: 'CONFIRMED', tableId: 't-1', note: null })

    await page.getByTestId('space-approval').getByRole('button', { name: 'Одобри' }).click()
    await expect(page.getByTestId('space-approval')).toContainText('Одобрено')

    level = 'VIEW'
    await page.reload()
    await expect(page.getByTestId('space-guests')).toContainText('Ана Петровска')
    await expect(page.getByRole('button', { name: /Предложи измена/ })).toHaveCount(0)
    await expect(page.getByTestId('guest-withdraw')).toHaveCount(0)
  })

  test(`a guest who changed meanwhile is shown again before the answer (${width})`, async ({ page }) => {
    const one = { change: { id: 'w-1', guestId: 'g-1', before: ANA, after: { ...ANA, status: 'CONFIRMED' }, note: 'Јави се вчера', status: 'WAITING', askedAt: '2026-12-31T09:00:00Z', decidedAt: null, answer: null }, by: 'Мира', now: ANA, moved: false }
    const sent = []
    await prepare(page, width, (path, method, request) => {
      if (path.endsWith('/decision')) {
        sent.push(request.postDataJSON())
        if (sent.length === 1) {
          Object.assign(one, { now: { ...ANA, status: 'DECLINED' }, moved: true })
          return { status: 409, body: '{"success":false,"message":"Гостинот е сменет во меѓувреме."}' }
        }
        Object.assign(one.change, { status: 'ACCEPTED', decidedAt: '2026-12-31T10:00:00Z' })
        return [one]
      }
      if (path.endsWith('/guest-wishes')) return [one]
      if (path.endsWith('/guests/page/households')) return { content: [], page: 0, size: 50, totalElements: 0, totalPages: 0, totalEntries: 0, matches: 0, totals: { total: 0, confirmed: 0, pending: 0, declined: 0 } }
      return null
    })
    await signIn(page, { userId: USER, eventId: EVENT, roles: ['AGENCY'] })
    await page.goto('/mk/dashboard/events/guests')
    await page.getByTestId('wish-accept').click()
    await expect(page.getByTestId('guest-wish')).toContainText('Гостинот е сменет откако')
    await shot(page, `wishes-${width}`)
    expect(await fits(page)).toBe(true)
    await page.getByTestId('wish-accept').click()
    await expect(page.getByTestId('guest-wish')).toHaveCount(0)
    expect(sent.map((each) => each.seen.status)).toEqual(['INVITED', 'DECLINED'])
  })

  test(`a paper is the team's until people are chosen for one version (${width})`, async ({ page }) => {
    const desk = { documents: [], recipients: [{ spaceId: 's-1', name: 'Мира', waiting: false }], mayShare: true }
    let shared
    await prepare(page, width, (path, method, request) => {
      if (path === `/events/${EVENT}/documents` && method === 'POST') {
        desk.documents.push({ id: 'd-1', category: 'VENUE', title: 'План', openUntil: null, versions: [{ id: 'v-1', version: 1, fileName: 'plan.pdf', size: 1, addedAt: '2026-12-31T09:00:00Z', sharedWith: [] }] })
        return desk
      }
      if (path.endsWith('/versions/v-1/shared')) { shared = request.postDataJSON(); desk.documents[0].versions[0].sharedWith = shared.spaces; return desk }
      return path === `/events/${EVENT}/documents` ? desk : null
    })
    await signIn(page, { userId: USER, eventId: EVENT, roles: ['AGENCY'] })
    await page.goto('/mk/dashboard/events/documents')
    await page.getByTestId('paper-new').click()
    await page.getByTestId('paper-title').fill('План')
    await expect(page.getByTestId('paper-save')).toBeDisabled()
    await page.getByTestId('paper-file').setInputFiles({ name: 'plan.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') })
    await page.getByTestId('paper-save').click()
    await expect(page.getByTestId('paper-version')).toContainText('Го гледа само тимот')
    await page.getByTestId('paper-share').click()
    await expect(page.getByTestId('paper-sharing')).toContainText('верзија 1')
    await page.getByTestId('paper-sharing').getByLabel('Мира').check()
    await shot(page, `papers-${width}`)
    expect(await fits(page)).toBe(true)
    await page.getByTestId('paper-share-save').click()
    await expect(page.getByTestId('paper-version')).toContainText('Го гледа: Мира')
    expect(shared).toEqual({ spaces: ['s-1'] })
  })

  test(`a collection off the board is sent to be approved (${width})`, async ({ page }) => {
    const items = [{ id: 'm-1', imageUrl: null, colour: '#556b2f', link: null, note: 'Маслинки' }, { id: 'm-2', imageUrl: null, colour: null, link: null, note: 'Свеќи' }]
    const list = []
    let sent
    await prepare(page, width, (path, method, request, url) => {
      if (path.endsWith('/moodboard')) return items
      if (path.endsWith('/moodboard/collections')) {
        if (method === 'POST') { const made = request.postDataJSON(); list.push({ id: 'c-1', name: made.name, description: made.description, items: items.filter((one) => made.items.includes(one.id)) }) }
        return list
      }
      if (path.endsWith('/approvers')) return [{ spaceId: 's-1', name: 'Мира', waiting: false }]
      if (path.endsWith('/draft')) return url.searchParams.get('itemId') === 'c-1' ? CONCEPT : null
      if (path === `/crm/approvals/event/${EVENT}`) { if (method === 'POST') sent = request.postDataJSON(); return [] }
      return null
    })
    await signIn(page, { userId: USER, eventId: EVENT, roles: ['AGENCY'] })
    await page.goto('/mk/dashboard/events/moodboard')
    await page.getByTestId('collection-new').click()
    await page.getByTestId('collection-name').fill('Рустик')
    await page.getByTestId('collection-form').getByLabel('Маслинки').check()
    await page.getByTestId('collection-save').click()
    await expect(page.getByTestId('collection')).toContainText('Маслинки')
    await shot(page, `collections-${width}`)
    expect(await fits(page)).toBe(true)
    await page.getByTestId('collection-send').click()
    await expect(page.getByTestId('approval-draft')).toContainText('Дрво и маслинки')
    await page.getByTestId('approval-send').click()
    await expect.poll(() => sent).toMatchObject({ kind: 'CONCEPT', itemId: 'c-1', title: 'Рустик', spaceId: 's-1' })
  })
}
