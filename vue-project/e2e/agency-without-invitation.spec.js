import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/**
 * An agency's event planned without an invitation (AG-08): the list and the
 * event say so, offer to add one, hide what only an invitation has, and lead
 * to the guests. An event with an invitation stays as it was.
 */
const OWNER = '11111111-1111-1111-1111-111111111111'
const PLAN = 'aaaaaaaa-0000-0000-0000-000000000001'
const INVITED = 'aaaaaaaa-0000-0000-0000-000000000002'

const row = (over) => ({
  eventId: PLAN, name: 'Отворање на салон', categoryType: 'CORPORATE', status: 'DRAFT', planning: 'ACTIVE', date: '2099-10-03',
  daysUntil: 90, location: 'Скопје', client: 'Ана Петрова', lead: { id: OWNER, name: 'Ана' }, myRole: null, tasksTotal: 4, tasksDone: 1,
  overdueTasks: 0, myOverdueTasks: null, guestCount: 12, confirmedCount: 7, declinedCount: 1, awaitingCount: 4, responseRate: 67,
  plannedBudget: 0, spentBudget: 0, vendorsAwaiting: 0, nextStep: null, invitation: 'NONE', mayEditInvitation: true, ...over,
})
const ROWS = [row({}), row({ eventId: INVITED, name: 'Марија и Филип', categoryType: 'WEDDING', status: 'ACTIVE', invitation: 'PUBLISHED' })]
const EVENTS = {
  [PLAN]: { id: PLAN, name: 'Отворање на салон', categoryType: 'CORPORATE', status: 'DRAFT', date: '2099-10-03', invitation: null },
  [INVITED]: { id: INVITED, name: 'Марија и Филип', categoryType: 'WEDDING', status: 'ACTIVE', date: '2099-10-03', invitation: { invitationName: 'invitations/editorial', invitationUrl: 'https://x.test/mk/invitations/editorial?eventId=2' } },
}
const ALL = ['event:read', 'event:write', 'guests:read', 'guests:write', 'guests:export', 'seating:read', 'seating:write', 'budget:read']

async function open(page, { scopes = ALL, counts = { total: 0, adults: 0, children: 0 }, rows = ROWS, guests = [], tables = [] } = {}) {
  await page.addInitScript(() => {
    localStorage.setItem('cookie_consent', 'declined')
    localStorage.setItem('cookie_consent_version', '2')
  })
  await page.route('**/v1/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace('/v1/api', '')
    const plain = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
    const ok = (data) => plain({ success: true, message: null, data })
    if (path === '/me/privileges') return ok([{ type: 'AGENCY', owner: true, privileges: ['agency:dashboard', 'agency:events'] }])
    if (path.endsWith('/guests/import/preview')) return ok(imported(new URL(route.request().url()).searchParams.get('column')))
    if (path.endsWith('/planning')) return ok({ state: 'DRAFT', used: 2, limit: 5, tier: 'AGENCY', mayManage: true, mayArchive: false })
    if (path === '/analytics/agency/events') return ok({ viewer: 'OWNER', available: rows.length, rows, organizers: [] })
    const event = path.match(/^\/events\/([0-9a-f-]{36})(\/my-access)?$/)
    if (event) return plain(event[2] ? { canEditInvitation: scopes.includes('event:write'), scopes } : EVENTS[event[1]])
    if (path === '/events') return plain(Object.values(EVENTS))
    if (path.includes('/count')) return plain(path.includes('status') ? { confirmed: 7, awaitingReply: 4, declined: 1, notInvited: 0 } : counts)
    if (path.endsWith('/guests/page/households')) {
      const n = guests.length
      return ok({ content: guests, page: 0, size: 50, totalElements: n, totalPages: n ? 1 : 0, totalEntries: n, matches: n, totals: { total: n, confirmed: n, pending: 0, declined: 0 } })
    }
    if (path.endsWith('/event-tables')) return plain(tables)
    if (/\/guests/.test(path)) return ok([])
    return ok(null)
  })
  await signIn(page, { userId: OWNER, eventId: 'none', lang: 'mk', roles: ['AGENCY', 'USER'] })
}

/** What the server says about a file whose names are under a header it does not know (AG-09). */
function imported(column) {
  const named = column === '0:NAME'
  const guest = { rowNumber: 2, name: 'Ана Петрова', email: '', phone: '070111222', tableName: 'Маса 1', child: null, householdName: 'Кумови', companions: 2, reply: 'CONFIRMED', status: 'NEW', issues: [] }
  const rows = named ? [guest,
    { ...guest, rowNumber: 3, name: 'Ана Петрова', phone: '070333444', companions: 0, reply: null, choice: 'ADD', issues: [{ code: 'NAMESAKE', params: { name: 'Ана Петрова', row: 2 } }] },
    { ...guest, rowNumber: 4, name: 'Сара', status: 'ERROR', companions: 0, reply: null, issues: [{ code: 'COMPANIONS_INVALID', params: { value: 'многу' } }] }] : []
  return {
    rows, newCount: named ? 2 : 0, existingCount: 0, errorCount: named ? 1 : 0, hasName: named,
    columns: [{ index: 0, header: 'Кој доаѓа', field: named ? 'NAME' : null, sample: 'Ана Петрова' },
      { index: 1, header: 'Телефон', field: 'PHONE', sample: '070111222' },
      { index: 2, header: 'Подарок', field: null, sample: 'сервис' }],
  }
}

const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)

for (const [name, width] of [['a phone of 360 px', 360], ['a desktop', 1280]]) {
  test(`from the list to the import, on ${name}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 800 })
    await open(page)
    await page.goto('/mk/agency/events?q=салон')

    const planned = page.getByRole('row', { name: /Отворање на салон/ })
    await expect(planned.getByTestId('event-invitation')).toHaveText('Без покана')
    await expect(planned.getByTestId('event-state')).toHaveText('Во подготовка')
    await expect(planned).toContainText('Ана Петрова')
    await expect(planned).toContainText('7 потврдиле')
    await expect(planned.getByTestId('event-add-invitation')).toBeVisible()
    await expect(page.getByRole('row', { name: /Марија и Филип/ }).getByTestId('event-add-invitation')).toHaveCount(0)
    expect(await fits(page)).toBe(true)
    await planned.scrollIntoViewIfNeeded()
    await page.screenshot({ path: info.outputPath('list.png') })

    await planned.locator('.name').click()
    await expect(page).toHaveURL(/events\/overview$/)
    await expect(page.getByTestId('overview-without')).toHaveText('Без покана')
    await expect(page.getByTestId('top-add-invitation')).toHaveText('Додај покана')
    await expect(page.getByTestId('top-edit-invitation')).toHaveCount(0)
    await expect(page.getByTestId('without-invitation')).toBeVisible()
    await expect(page.locator('.snav a[href$="invitation-links"]')).toHaveCount(0)
    expect(await fits(page)).toBe(true)
    await page.waitForTimeout(900)
    await page.screenshot({ path: info.outputPath('overview.png') })

    await page.getByTestId('without-import').click()
    await expect(page).toHaveURL(/events\/guests/)
    await expect(page.getByRole('dialog', { name: 'Увоз на гости' })).toBeVisible()

    const dialog = page.getByRole('dialog', { name: 'Увоз на гости' })
    await expect(dialog.getByTestId('import-places')).toContainText('Активни настани: 2 од 5')
    await page.screenshot({ path: info.outputPath('import-file.png') })
    await dialog.getByTestId('import-file').setInputFiles({ name: 'gosti.csv', mimeType: 'text/csv', buffer: Buffer.from('x') })
    await expect(dialog.getByTestId('import-columns')).toContainText('Не најдовме колона со имиња')
    await expect(dialog.getByTestId('import-confirm')).toBeDisabled()
    await dialog.getByTestId('import-column-0').selectOption('NAME')
    await expect(dialog.getByTestId('import-row')).toHaveCount(3)
    await expect(dialog.getByTestId('import-confirm')).toBeEnabled()
    expect(await fits(page)).toBe(true)
    await dialog.getByTestId('import-choice-3').selectOption('SKIP')
    await expect(dialog.getByTestId('import-confirm')).toHaveText('Увези 1 гостин')
    await dialog.getByTestId('import-duplicates').scrollIntoViewIfNeeded()
    await page.screenshot({ path: info.outputPath('import-preview.png') })

    await page.goBack()
    await page.goBack()
    await expect(page).toHaveURL(/agency\/events\?q=/)
    await expect(page.getByPlaceholder(/.+/).and(page.locator('.search-field input'))).toHaveValue('салон')
  })
}

test('the guests of an event without an invitation are added and answered for by hand', async ({ page }, info) => {
  await open(page)
  await page.goto('/mk/agency/events')
  await page.getByRole('row', { name: /Отворање на салон/ }).locator('.name').click()
  await page.locator('.snav a[href$="/guests"]').click()

  const empty = page.getByTestId('guests-empty')
  await expect(empty).toContainText('Додадете ги рачно или увезете листа')
  await expect(page.getByTestId('guests-empty-import')).toBeVisible()
  await expect(page.getByTestId('guests-empty-share')).toHaveCount(0)
  await page.screenshot({ path: info.outputPath('guests.png') })
})

test('companions, who answered and a full table, by hand and without an invitation (AG-11)', async ({ page }, info) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await open(page, {
    counts: { total: 3, adults: 3, children: 0 },
    guests: [{ id: 'g1', eventId: PLAN, name: 'Ана Петрова', inviteStatus: 'CONFIRMED', replySource: 'MANUAL', numOfGuests: 3, tableNumber: null }],
    tables: [{ id: 't1', eventId: PLAN, title: 'Маса 1', maxGuest: 4, assignedGuests: 2 }],
  })
  await page.goto('/mk/agency/events')
  await page.getByRole('row', { name: /Отворање на салон/ }).locator('.name').click()
  await expect(page).toHaveURL(/events\/overview$/)
  await page.goto('/mk/dashboard/events/guests')

  const guest = page.locator('tr.clickable-row')
  await expect(guest).toContainText('+2')
  await expect(guest.getByTestId('reply-source')).toHaveText('внесено рачно')
  await guest.locator('.table-select').selectOption('t1')
  const full = page.getByRole('alertdialog').or(page.getByRole('dialog')).filter({ hasText: 'има 4 места' })
  await expect(full).toBeVisible()
  await page.screenshot({ path: info.outputPath('full.png') })
  await full.getByRole('button', { name: 'Откажи' }).click()
  await expect(guest.locator('.table-select')).toHaveValue('unassigned')

  await guest.locator('.guest-name').click()
  await expect(page.getByTestId('guest-companions')).toHaveValue('2')
  await page.getByTestId('guest-companions').scrollIntoViewIfNeeded()
  expect(await fits(page)).toBe(true)
  await page.screenshot({ path: info.outputPath('form.png') })
})

test('"Add invitation" in the list opens the choice of design for that event', async ({ page }) => {
  await open(page)
  await page.goto('/mk/agency/events')
  await page.getByTestId('event-add-invitation').click()
  await expect(page).toHaveURL(/events\/invitations\?then=edit$/)
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('onboarding_state_v1')).eventId)).toBe(PLAN)
})

test('an event with an invitation keeps its edit and share ways', async ({ page }) => {
  await open(page, { counts: { total: 12, adults: 12, children: 0 } })
  await page.goto('/mk/agency/events')
  await page.getByRole('row', { name: /Марија и Филип/ }).locator('.name').click()
  await expect(page.getByTestId('top-edit-invitation')).toBeVisible()
  await expect(page.locator('.snav a[href$="invitation-links"]')).toHaveCount(1)
  await expect(page.getByTestId('without-invitation')).toHaveCount(0)
})

test('somebody without the budget or the right to change the event is not offered them', async ({ page }) => {
  await open(page, { scopes: ['event:read', 'guests:read'], rows: [row({ mayEditInvitation: false })] })
  await page.goto('/mk/agency/events')
  await expect(page.getByTestId('event-invitation')).toBeVisible()
  await expect(page.getByTestId('event-add-invitation')).toHaveCount(0)
  await page.getByRole('row', { name: /Отворање на салон/ }).locator('.name').click()
  await expect(page.getByTestId('without-invitation')).toBeVisible()
  await expect(page.getByTestId('without-import')).toHaveCount(0)
  await expect(page.getByTestId('without-add-invitation')).toHaveCount(0)
  await expect(page.locator('main')).not.toContainText('Преостанат буџет')
})
