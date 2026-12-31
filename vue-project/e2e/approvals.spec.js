/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** One version goes to one person: they approve it or say what to change, and the agency reads the answer (AG-77). */
const USER = '11111111-1111-1111-1111-111111111111'
const EVENT = '22222222-2222-2222-2222-222222222222'
const PROGRAMME = { moments: [{ time: '18:00', endTime: '19:00', nextDay: false, type: 'RECEPTION', title: 'Пречек', titleI18n: null, space: 'Градина' }, { time: '00:30', endTime: null, nextDay: true, type: null, title: 'Торта', titleI18n: null, space: null }] }
const BUDGET = { plans: [{ name: 'План', amount: 5000, currency: 'EUR', items: [{ category: 'MUSIC', name: 'Бенд', planned: 1000, agreed: 900 }] }] }
const row = (more) => ({ id: 'a-1', kind: 'PROGRAMME', version: 1, title: 'Програма', note: null, approver: 'Мира', status: 'PENDING', dueDate: null, askedAt: '2026-12-30T10:00:00Z', decidedAt: null, decidedBy: null, comment: null, superseded: false, changed: false, mine: false, ...more })

async function prepare(page, width, answer) {
  await page.setViewportSize({ width, height: 900 })
  await page.route('**/v1/api/**', async (route) => {
    const request = route.request()
    const own = answer(new URL(request.url()), request)
    if (Number.isInteger(own?.status)) return route.fulfill({ contentType: 'application/json', ...own })
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: own ?? null }) })
  })
  await page.addInitScript(() => {
    localStorage.setItem('cookie_consent', 'declined')
    localStorage.setItem('cookie_consent_version', '2')
  })
}
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
const shot = (page, name) => (process.env.SHOTS ? page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }) : null)

for (const width of [360, 1280]) {
  test(`the agency sees what it sends, and the answer beside each version (${width})`, async ({ page }) => {
    let list = [
      row({ id: 'a-2', version: 2, status: 'APPROVED', decidedAt: '2026-12-31T09:00:00Z', changed: true }),
      row({ status: 'REJECTED', decidedAt: '2026-12-30T12:00:00Z', comment: 'Тортата порано' }),
    ]
    let sent
    await prepare(page, width, (url, request) => {
      const path = url.pathname.replace('/v1/api', '')
      if (path === `/crm/approvals/event/${EVENT}` && request.method() === 'POST') {
        sent = request.postDataJSON()
        list = [row({ id: 'a-3', kind: 'MENU', note: sent.note, dueDate: sent.dueDate }), ...list]
        return list[0]
      }
      if (path === `/crm/approvals/event/${EVENT}`) return list
      if (path.endsWith('/approvers')) return [{ spaceId: 's-1', name: 'Мира', waiting: false }]
      if (path.endsWith('/draft')) return { PROGRAMME, BUDGET, MENU: null }[url.searchParams.get('kind')]
      if (path.endsWith('/content')) return PROGRAMME
      return null
    })
    await signIn(page, { userId: USER, eventId: EVENT, roles: ['AGENCY'] })
    await page.goto(`/mk/dashboard/events/approvals`)
    const rows = page.getByTestId('approval-row')
    await expect(rows).toHaveCount(2)
    await expect(rows.first()).toContainText('Изменето по одобрувањето')
    await expect(rows.nth(1)).toContainText('Тортата порано')
    await expect(page.getByTestId('approval-answer')).toHaveCount(0)
    await rows.nth(1).getByRole('button', { name: 'Погледни ја верзијата' }).click()
    await expect(rows.nth(1).getByTestId('approval-content')).toContainText('Градина')
    await shot(page, `appr-list-${width}`)
    expect(await fits(page)).toBe(true)

    await page.getByTestId('approval-ask').click()
    const send = page.getByTestId('approval-send')
    await expect(page.getByTestId('approval-draft')).toContainText('Напишете го менито')
    await expect(send).toBeDisabled()
    await page.getByTestId('approval-kind').selectOption('BUDGET')
    await expect(page.getByTestId('approval-draft')).toContainText('Бенд')
    await expect(page.getByTestId('approval-draft')).toContainText('Добавувачите, плаќањата и описите не се испраќаат')
    await shot(page, `appr-ask-${width}`)
    await page.getByTestId('approval-kind').selectOption('MENU')
    await page.getByTestId('approval-text').fill('Риба и торта')
    await expect(page.getByTestId('approval-draft')).toContainText('Риба и торта')
    await send.click()
    await expect(rows).toHaveCount(3)
    expect(sent).toMatchObject({ kind: 'MENU', title: 'Мени', text: 'Риба и торта', spaceId: 's-1', dueDate: null })
  })

  test(`the client approves one version and asks for a change in another (${width})`, async ({ page }) => {
    const asked = (more) => ({ id: 'a-1', kind: 'PROGRAMME', version: 2, title: 'Програма', note: 'Погледнете го крајот', dueDate: '2027-01-10', status: 'PENDING', open: true, answeredAt: null, answeredBy: null, comment: null, content: PROGRAMME, ...more })
    const view = {
      id: 's-1', title: 'Свадба на Мира', date: '2027-06-12', cancelled: false, level: 'DECIDE', until: null, organizer: null,
      agency: { name: 'Бела', phone: null, email: 'bela@agency.test', website: null }, tasks: [], documents: [], offers: [],
      approvals: [asked(), asked({ id: 'a-2', kind: 'BUDGET', version: 1, note: null, dueDate: null, content: BUDGET })],
    }
    const said = []
    await prepare(page, width, (url, request) => {
      const path = url.pathname.replace('/v1/api', '')
      const decided = path.match(/approvals\/(a-\d)\/decision$/)
      if (decided) {
        const body = request.postDataJSON()
        said.push(body)
        Object.assign(view.approvals.find((one) => one.id === decided[1]), { open: false, status: body.approve ? 'APPROVED' : 'REJECTED', answeredAt: '2026-12-31T09:00:00Z', answeredBy: 'Мира', comment: body.comment })
      }
      if (path === '/client-spaces') return [{ id: 's-1', title: view.title, date: view.date, agency: 'Бела' }]
      if (path.startsWith('/client-spaces/s-1')) return view
      return null
    })
    await signIn(page, { userId: USER, eventId: 'none', roles: ['USER'] })
    await page.goto('/mk/shared/s-1')
    const cards = page.getByTestId('space-approval')
    await expect(cards).toHaveCount(2)
    await expect(cards.first()).toContainText('Градина')
    await shot(page, `appr-client-${width}`)
    await cards.first().getByTestId('approval-yes').click()
    await expect(cards.first()).toContainText('Одобрено')
    await cards.nth(1).getByTestId('approval-change').click()
    await expect(cards.nth(1).getByTestId('approval-send-change')).toBeDisabled()
    await cards.nth(1).getByTestId('approval-comment').fill('Помалку за музика')
    await cards.nth(1).getByTestId('approval-send-change').click()
    await expect(cards.nth(1)).toContainText('Побарана промена')
    await expect(page.getByTestId('approval-answer')).toHaveCount(0)
    expect(said).toEqual([{ approve: true, comment: null }, { approve: false, comment: 'Помалку за музика' }])
    expect(await fits(page)).toBe(true)
  })
}

test('the client opens the very version of the invitation they are asked about', async ({ page }) => {
  const content = {
    event: { id: EVENT, name: 'Свадба', nameI18n: null, date: '2027-06-12', startDate: '2027-06-12T16:00:00Z', endDate: null, eventCategory: 'WEDDING', coupleNames: { groom: 'Иван', bride: 'Мирјанка' }, message: 'Дојдете', messageI18n: null, heroImageUrl: null, lang: 'mk', timezone: 'Europe/Skopje' },
    location: { venueName: 'Езерски двор', address: 'Кеј 1', city: 'Охрид' }, ourStory: [], ourStoryImages: [], collageImages: [], weddingDetails: [], agenda: [],
    rsvpConfig: null, entry: null, theme: null, sectionOrder: null, sectionVisibility: null, sectionLayouts: null, invitationName: process.env.DESIGN || 'ohrid', companyInfo: null, schoolInfo: null, celebratedAge: null,
  }
  const asked = []
  await prepare(page, 390, (url) => {
    const path = url.pathname.replace('/v1/api', '')
    asked.push(path)
    if (path === '/client-spaces') return [{ id: 's-1', title: 'Свадба', date: null, agency: 'Бела' }]
    if (path === '/client-spaces/s-1/approvals/a-1') return content
    if (path === '/client-spaces/s-1') {
      return { id: 's-1', title: 'Свадба', date: null, cancelled: false, level: 'DECIDE', until: null, organizer: null, agency: { name: 'Бела', phone: null, email: null }, tasks: [], documents: [], offers: [],
        approvals: [{ id: 'a-1', kind: 'INVITATION', version: 1, title: 'Покана', note: null, dueDate: null, status: 'PENDING', open: true, answeredAt: null, comment: null, content }] }
    }
    return null
  })
  await signIn(page, { userId: USER, eventId: 'none', roles: ['USER'] })
  await page.goto('/mk/shared/s-1')
  await expect(page.getByTestId('invitation-version')).toContainText('Мирјанка & Иван · 12.06.2027 · Езерски двор, Кеј 1, Охрид')
  await page.getByTestId('invitation-open').click()
  const inside = page.frameLocator('[data-testid=invitation-version] iframe')
  // An animated design is drawn in a frame or a shadow root of its own.
  await expect.poll(async () => {
    const texts = await Promise.all(page.frames().map((frame) => frame.evaluate(() => {
      const read = (root) => [root.textContent, ...[...root.querySelectorAll('*')].filter((one) => one.shadowRoot).map((one) => read(one.shadowRoot))].join(' ')
      return read(document.body)
    }).catch(() => '')))
    return texts.slice(1).join(' ')
  }, { timeout: 15000 }).toContain('Мирјанка')
  await expect(inside.getByTestId('sample-preview-badge')).toHaveCount(0)
  await page.waitForTimeout(2500)
  await shot(page, 'appr-invite')
  expect(asked).toContain('/client-spaces/s-1/approvals/a-1')
  expect(asked.filter((path) => path.startsWith('/public/invitation-page') || path === `/events/${EVENT}` || path === '/public/media' || path.includes('view'))).toEqual([])
})

test('the couple whose event it is answers on their own page, and cannot ask', async ({ page }) => {
  let said
  await prepare(page, 390, (url, request) => {
    const path = url.pathname.replace('/v1/api', '')
    if (path.endsWith('/decision')) { said = request.postDataJSON(); return row({ status: 'APPROVED' }) }
    if (path === `/crm/approvals/event/${EVENT}`) return [row(said ? { status: 'APPROVED', decidedAt: '2026-12-31T09:00:00Z' } : { mine: true, approver: null })]
    return null
  })
  await signIn(page, { userId: USER, eventId: EVENT, roles: ['USER'], packages: ['INV_PREMIUM'] })
  await page.goto('/mk/dashboard/events/approvals')
  await expect(page.getByTestId('approval-ask')).toHaveCount(0)
  await page.getByTestId('approval-yes').click()
  await expect(page.getByTestId('approval-row')).toContainText('Одобрено')
  expect(said).toEqual({ approve: true, comment: null })
})
