/* global process, Buffer */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** The agency chooses what one person sees and looks at it first; that person sees that and nothing else (AG-75, AG-76). */
const USER = '11111111-1111-1111-1111-111111111111'
const EMPTY = {
  id: 's-1', title: 'Свадба на Мира', date: '2027-06-12', cancelled: false, level: 'DECIDE', until: null, organizer: 'Ана',
  agency: { name: 'Бела', phone: '070 111 222', email: 'bela@agency.test', website: null }, tasks: [], documents: [], offers: [],
}
const OFFER = {
  status: 'SENT', open: true,
  offer: {
    id: 'o-2', version: 2, title: 'Целосна организација', scope: 'Од првата средба до последниот танц.', total: 90000, currency: 'MKD', validUntil: '2027-01-20', terms: null,
    lines: [{ name: 'Организација', amount: 80000, extra: false }, { name: 'Осветлување', amount: 10000, extra: true }],
  },
}
const BRAND = { logoUrl: null, primaryColor: '#662244', accentColor: '#c9a227', surfaceColor: '#fff7f0', textColor: '#33111f' }
const FULL = {
  ...EMPTY, offers: [OFFER],
  tasks: [{ id: 't-1', title: 'Проба на менито', date: '2027-02-10', done: false }, { id: 't-2', title: 'Избор на сала', date: '2026-12-01', done: true }],
  documents: [{ id: 'c-1', title: 'Договор', annex: false, status: 'SENT', signedOn: null, endsOn: null, fileName: 'dogovor.pdf', signedName: null }],
}

async function prepare(page, width, answer) {
  await page.setViewportSize({ width, height: 900 })
  await page.route('**/v1/api/**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace('/v1/api', '')
    const own = answer(path, request.method(), request)
    if (Number.isInteger(own?.status)) return route.fulfill({ contentType: 'application/json', ...own })
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: own ?? null }) })
  })
  await page.addInitScript(() => {
    localStorage.setItem('cookie_consent', 'declined')
    localStorage.setItem('cookie_consent_version', '2')
  })
}

const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)

for (const width of [360, 1280]) {
  test(`the client is invited and what they see is looked at before it is shared (${width})`, async ({ page }) => {
    const rows = []
    const desk = {
      choices: [{ kind: 'OFFER', id: 'l-1', title: 'Целосна организација', detail: '2' }, { kind: 'CONTRACT', id: 'c-1', title: 'Договор', detail: 'SENT' }, { kind: 'TASK', id: 't-1', title: 'Проба на менито', detail: '2027-02-10' }],
      shared: [], view: EMPTY,
    }
    let invited
    let shared
    await prepare(page, width, (path, method, request) => {
      if (path === '/crm/clients/mira/spaces' && method === 'POST') {
        invited = request.postDataJSON()
        rows.push({ id: 's-1', title: 'Свадба на Мира', eventId: 'e-1', leadId: null, email: invited.email, name: invited.name, level: invited.level, until: null, state: 'WAITING', mine: true })
        return { spaces: rows, token: 'abc', sent: true }
      }
      if (path === '/crm/clients/mira/spaces') return rows
      if (path === '/crm/client-spaces/s-1/preview') return FULL
      if (path === '/crm/client-spaces/s-1/shared') { shared = request.postDataJSON().items; return { ...desk, space: rows[0], shared, view: FULL } }
      if (path === '/crm/client-spaces/s-1') return { ...desk, space: rows[0] }
      if (path === '/crm/clients/mira/contracts') return { contracts: [], offers: [] }
      if (path === '/crm/clients/mira') {
        return { id: 'mira', kind: 'PERSON', name: 'Мира', notes: null, matches: [], requests: [],
          contacts: [{ id: 'p-1', name: 'Мира Петрова', email: 'mira@client.test' }], events: [{ id: 'e-1', name: 'Свадба на Мира', date: '2027-06-12', open: true, status: 'PLANNING' }] }
      }
      if (path === '/crm/clients' || path === '/crm/leads') return []
      if (path === '/me/privileges') return [{ type: 'AGENCY', owner: true, privileges: ['agency:dashboard', 'agency:crm', 'agency:crm-edit', 'agency:finance'] }]
      return null
    })
    await signIn(page, { userId: USER, eventId: 'none', lang: 'mk', roles: ['AGENCY', 'USER'] })
    await page.goto('/mk/agency/pipeline?view=clients&client=mira')

    await page.getByTestId('space-new').click()
    await page.getByLabel('Лице од клиентот').selectOption('p-1')
    await expect(page.getByTestId('space-email')).toHaveValue('mira@client.test')
    await page.getByTestId('space-save-person').click()
    await expect(page.getByTestId('space-row')).toContainText('Чека прифаќање')
    expect(invited).toMatchObject({ eventId: 'e-1', leadId: null, email: 'mira@client.test', level: 'DECIDE' })

    await page.getByTestId('space-share').click()
    await page.getByTestId('space-desk').getByLabel(/Целосна организација/).check()
    await page.getByTestId('space-preview').click()
    await expect(page.getByTestId('space-seen')).toContainText('Од првата средба')
    expect(shared).toBeUndefined()
    await page.getByTestId('space-save').click()
    await expect.poll(() => shared).toEqual([{ kind: 'OFFER', id: 'l-1' }])
    if (process.env.SHOTS) await page.getByTestId('client-spaces').screenshot({ path: `${process.env.SHOTS}/space-agency-${width}.png` })
    expect(await fits(page)).toBe(true)
  })

  test(`a client sees what is shared, and a closed space takes it off the screen (${width})`, async ({ page }) => {
    let closed = false
    await prepare(page, width, (path) => {
      if (path === '/client-spaces') return closed ? [] : [{ id: 's-1', title: 'Свадба на Мира', date: '2027-06-12', agency: 'Бела' }, { id: 's-2', title: 'Крштевка', date: null, agency: 'Бела' }]
      if (closed) return { status: 404, body: '{"success":false,"message":"nema"}' }
      if (path === '/client-spaces/s-1/offers/o-2/pdf') return { status: 200, contentType: 'application/pdf', body: Buffer.from('x') }
      if (path === '/client-spaces/s-1') return { ...FULL, brand: BRAND }
      if (path === '/client-spaces/s-2') return { ...EMPTY, id: 's-2', title: 'Крштевка' }
      return null
    })
    await signIn(page, { userId: USER, eventId: 'none', lang: 'mk', roles: ['USER'] })
    await page.goto('/mk/shared')
    await page.getByRole('link', { name: /Свадба на Мира/ }).click()

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Свадба на Мира')
    await expect(page.getByTestId('client-space')).toContainText('Чека ваш одговор')
    await expect(page.getByTestId('space-brand')).toHaveText('Бела')
    await expect(page.locator('[data-testid="client-space"] .btn-primary').first()).toHaveCSS('background-color', 'rgb(102, 34, 68)')
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Преземи PDF' }).click()
    expect((await download).suggestedFilename()).toBe('ponuda-v2.pdf')
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/space-client-${width}.png`, fullPage: true })
    expect(await fits(page)).toBe(true)

    await page.getByTestId('space-choice').selectOption('s-2')
    await expect(page.getByTestId('space-contact')).toContainText('Сè уште нема споделени информации')
    await expect(page.getByTestId('space-contact')).toContainText('070 111 222')
    await expect(page.getByTestId('space-brand')).toHaveCount(0)

    await page.getByTestId('space-choice').selectOption('s-1')
    await expect(page.getByTestId('space-offer')).toBeVisible()
    closed = true
    await page.getByRole('button', { name: 'dogovor.pdf' }).click()
    await expect(page.getByTestId('space-gone')).toBeVisible()
    await expect(page.getByTestId('space-offer')).toHaveCount(0)
  })
}

test('an invitation to a space opens it, and somebody with no event of their own lands there', async ({ page }) => {
  await prepare(page, 1280, (path) => {
    if (path === '/public/agency-invites/abc') return { kind: 'SPACE', agencyName: 'Бела', email: 'mira@client.test', status: 'PENDING' }
    if (path === '/agency-invites/accept') return { kind: 'SPACE', spaceId: 's-1' }
    if (path === '/client-spaces') return [{ id: 's-1', title: 'Свадба на Мира', date: null, agency: 'Бела' }]
    if (path === '/client-spaces/s-1') return EMPTY
    return null
  })
  await signIn(page, { userId: USER, eventId: 'none', lang: 'mk', roles: ['USER'], email: 'mira@client.test' })
  await page.goto('/mk/agency-invite?token=abc')
  await page.getByRole('button', { name: 'Отвори' }).click()
  await expect(page).toHaveURL(/\/mk\/shared\/s-1$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Свадба на Мира')
})

for (const width of [360, 1280]) {
  test(`an offer is sent back with a comment, and its next version is accepted (${width})`, async ({ page }) => {
    const offer = structuredClone(OFFER)
    let returned
    let refuse = false
    await prepare(page, width, (path, method, request) => {
      const view = () => ({ ...FULL, offers: [offer] })
      if (path === '/client-spaces') return [{ id: 's-1', title: 'Свадба на Мира', date: null, agency: 'Бела' }]
      if (path === '/client-spaces/s-1/offers/o-2/return') {
        returned = request.postDataJSON().comment
        Object.assign(offer, { status: 'DECLINED', open: false, answeredBy: 'Мира', answeredAt: '2026-12-31T10:00:00Z', comment: returned })
        return view()
      }
      if (path === '/client-spaces/s-1/offers/o-3/accept') {
        if (refuse) return { status: 422, body: '{"success":false,"message":"ne"}' }
        Object.assign(offer, { status: 'ACCEPTED', open: false, answeredBy: 'Мира', answeredAt: '2026-12-31T11:00:00Z' })
        return view()
      }
      return path === '/client-spaces/s-1' ? view() : null
    })
    await signIn(page, { userId: USER, eventId: 'none', lang: 'mk', roles: ['USER'] })
    await page.goto('/mk/shared/s-1')

    await page.getByTestId('offer-return').click()
    await expect(page.getByTestId('return-send')).toBeDisabled()
    await page.getByTestId('return-comment').fill('Без осветлување')
    await page.getByTestId('return-send').click()
    await expect(page.getByTestId('offer-answer')).toContainText('Побарана измена од Мира')
    expect(returned).toBe('Без осветлување')
    await expect(page.getByTestId('offer-accept')).toHaveCount(0)

    Object.assign(offer, structuredClone(OFFER), { answeredBy: null, answeredAt: null, comment: null })
    Object.assign(offer.offer, { id: 'o-3', version: 3 })
    await page.reload()
    refuse = true
    await page.getByTestId('offer-accept').click()
    await page.getByRole('dialog').getByRole('button', { name: 'Прифати понуда' }).click()
    await expect(page.getByRole('alert')).toContainText('Одговорот не е зачуван')
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/offer-answer-${width}.png`, fullPage: true })
    refuse = false
    await page.getByTestId('offer-accept').click()
    await page.getByRole('dialog').getByRole('button', { name: 'Прифати понуда' }).click()
    await expect(page.getByTestId('offer-answer')).toContainText('Прифатено од Мира')
    await expect(page.getByRole('alert')).toHaveCount(0)
    expect(await fits(page)).toBe(true)
  })
}
