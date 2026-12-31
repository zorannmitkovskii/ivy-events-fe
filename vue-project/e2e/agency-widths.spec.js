/* global process */
import { test, expect } from '@playwright/test'
import { fakeToken, signIn } from './support/session.js'

/**
 * AG-127: the agency's way from signing in to guests and seating, in three
 * languages, at three widths and by keyboard. The browser stands in New York:
 * every day and hour must still be the event's own.
 */
test.use({ timezoneId: 'America/New_York' })

const OWNER = '11111111-1111-1111-1111-111111111111'
const EVENT = '13131313-1313-1313-1313-131313131313'
const IVANA = { id: '22222222-2222-2222-2222-222222222222', name: 'Ивана Константиновска' }
const NAME = 'Александра & Константин'
const AGENCY = ['dashboard', 'events', 'calendar', 'tasks', 'pipeline', 'users', 'vendors', 'reports', 'site', 'settings', 'privileges']
const OF_EVENT = ['overview', 'guests', 'tables', 'tasks', 'budget', 'agenda', 'team', 'quotes', 'catering', 'calendar', 'settings']

const row = {
  eventId: EVENT, name: NAME, categoryType: 'WEDDING', status: 'ACTIVE', date: '2099-06-12', daysUntil: 9, location: 'Скопје', client: NAME,
  lead: IVANA, myRole: null, tasksTotal: 11, tasksDone: 3, overdueTasks: 8, myOverdueTasks: null, guestCount: 30, confirmedCount: 21,
  declinedCount: 4, awaitingCount: 5, responseRate: 83, plannedBudget: 520000, spentBudget: 375440, vendorsAwaiting: 1,
  nextStep: { title: 'Потврди го кетерингот', dueAt: '2099-06-01T12:00:00' },
}
const HOME = {
  viewer: 'OWNER', today: '2099-06-03', rangeDays: 7, riskWindowDays: 30,
  kpis: { activeEvents: 1, activeEventsSoon: 1, overdueTasks: 8, myOverdueTasks: null, awaitingRsvp: 5, vendorsAwaiting: 1, vendorsAwaitingEvents: 1, overBudgetEvents: 0 },
  attention: [{ eventId: EVENT, eventName: NAME, kind: 'TASKS', count: 8, daysUntil: 9, lead: IVANA, subjects: [] }],
  deadlines: [{ date: '2099-06-12', kind: 'EVENT_DAY', title: NAME, eventId: EVENT, eventName: NAME, assignee: null }],
  events: [row],
  vendorDecisions: [{ bookingId: 'b-1', vendorName: 'Кетеринг Вардар', title: 'Вечера', stage: 'TENTATIVE', eventId: EVENT, eventName: NAME, eventDate: '2099-06-12' }],
  team: { members: [{ ...IVANA, activeEvents: 2, tasksThisWeek: 0, overdueTasks: 6 }], unassignedOverdue: 2 },
  budget: { planned: 520000, spent: 375440, overBudgetEvents: 0, events: [{ eventId: EVENT, name: NAME, planned: 520000, spent: 375440 }] },
}
const TASKS = {
  viewer: 'OWNER', riskWindowDays: 30, team: [IVANA], events: [{ eventId: EVENT, name: NAME, active: true }],
  tasks: [{ id: 't1', eventId: EVENT, eventName: NAME, title: 'Потврди го точниот број на гости со ресторанот', status: 'PENDING', priority: 'HIGH', dueAt: '2020-06-11T22:30:00', overdue: true, sortOrder: 0, assignee: IVANA, steps: 2, stepsDone: 1 }],
}
const entry = (id, kind, title, from, more = {}) =>
  ({ id, kind, eventId: EVENT, title, from, until: from, time: null, endTime: null, person: IVANA, done: false, overdue: false, ...more })
const CALENDAR = {
  viewer: 'OWNER', zone: 'Europe/Skopje', today: '2099-06-10', riskWindowDays: 30,
  events: [{ eventId: EVENT, name: NAME, categoryType: 'WEDDING', status: 'ACTIVE', draft: false, cancelled: false }],
  entries: [entry('t0', 'TASK', 'Потврди мени', '2099-06-08', { overdue: true }), entry(EVENT, 'EVENT', NAME, '2099-06-12', { time: '18:00:00' })],
}
const LEADS = [{ id: 'lead-1', name: 'Свадба Ристески', stage: 'INQUIRY', source: 'instagram', nextAction: 'Јави се за термин', nextActionAt: '2020-01-01', expectedValue: 60000, convertedEventId: null, lostReason: null }]
const TABLES = [{ id: 't-1', title: 'Маса на младенците', maxGuest: 4, elementType: 'TABLE', layoutVersion: 3, guests: [] }]
const GUESTS = [['g-1', 'Александра Константиновска-Петрова', 'CONFIRMED'], ['g-2', 'Марко Петров', 'DECLINED'], ['g-3', 'Миа Петрова', 'PENDING']]
  .map(([id, name, inviteStatus]) => ({ id, name, inviteStatus, numOfGuests: 1, tableNumber: null, email: 'aleksandra@example.com', phone: '+38970111222' }))
const PROGRAMME = [{ id: 'p-1', title: 'Прием', type: null, startsAt: '18:00', endsAt: '19:00', nextDay: false, visibility: 'PUBLIC', space: 'Голема сала', responsible: IVANA.name, contactPhone: '070 111 222', vendor: null, preparation: null, note: null }]
const PRIVILEGES = [{ type: 'AGENCY', owner: true, privileges: ['dashboard', 'events', 'crm', 'calendar', 'tasks', 'team', 'vendors', 'reports', 'settings'].map((one) => `agency:${one}`) }]
const PAGE = (content) => ({ content, totalElements: content.length, totalPages: 1, last: true, number: 0, size: 50 })
const wrapped = (data) => ({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, message: null, data }) })
const bare = (data) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(data) })

async function stub(page) {
  const seated = []
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route('**/v1/api/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^.*\/v1\/api/, '')
    if (path === '/analytics/agency/home') return route.fulfill(wrapped(HOME))
    if (path === '/analytics/agency/events') return route.fulfill(wrapped({ viewer: 'OWNER', available: 1, riskWindowDays: 30, rows: HOME.events, organizers: [] }))
    if (path === '/analytics/agency/tasks') return route.fulfill(wrapped(TASKS))
    if (path === '/analytics/agency/calendar') return route.fulfill(wrapped(CALENDAR))
    if (path === '/crm/leads') return route.fulfill(wrapped(LEADS))
    if (path === '/me/privileges') return route.fulfill(wrapped(PRIVILEGES))
    if (path === `/events/${EVENT}`) return route.fulfill(bare({ id: EVENT, name: NAME, categoryType: 'WEDDING', status: 'ACTIVE', date: '2099-06-12', location: 'Скопје', invitation: { invitationName: 'coastal-breeze' } }))
    if (path === '/events') return route.fulfill(bare([{ id: EVENT, name: NAME, categoryType: 'WEDDING', status: 'ACTIVE' }]))
    if (path.endsWith('/add-ons')) return route.fulfill(wrapped({ packages: ['INV_PREMIUM'], hasGallery: true, hasPlanning: true, hasManagement: true, hasInvitationExtras: true, onSale: [], owned: [], upgradeCredits: {}, notSold: [] }))
    if (path.endsWith('/programme')) return route.fulfill(wrapped(PROGRAMME))
    if (path.endsWith('/seating/tables')) return route.fulfill(wrapped(TABLES))
    if (path.endsWith('/seating/unseated')) return route.fulfill(wrapped(GUESTS))
    if (path.endsWith('/seating/lock')) return route.fulfill(wrapped({ granted: true, readOnly: false, lock: null }))
    if (path.endsWith('/seating/seat-group')) { seated.push(route.request().postDataJSON()); return route.fulfill(wrapped(TABLES[0])) }
    if (path === '/event-tables' || path === '/guests/perTable') return route.fulfill(bare([]))
    if (path === '/guests/count') return route.fulfill(bare({ total: 3, adults: 3, children: 0 }))
    if (path === '/guests/status') return route.fulfill(bare({ confirmed: 1, declined: 1, awaitingReply: 1, notInvited: 0 }))
    if (path === '/guests/page' || path === '/guests/households') return route.fulfill(bare(PAGE(GUESTS)))
    if (path === '/guests') return route.fulfill(bare(GUESTS))
    if (path === '/tasks') return route.fulfill(bare([{ id: 't-1', title: 'Потврди мени', status: 'PENDING', priority: 'HIGH', date: '2099-05-12T22:30:00', suggested: false }]))
    return route.fulfill(wrapped(null))
  })
  await page.route('**/public/media**', (route) => route.fulfill(wrapped(PAGE([]))))
  await page.route('**/public/users/login', (route) => route.fulfill(bare({ access_token: fakeToken({ sub: OWNER, roles: ['AGENCY'] }), refresh_token: 'r' })))
  return seated
}

/** What a person would complain about on this screen, in words. */
const complaints = (page) => page.evaluate(() => {
  const found = []
  const over = document.documentElement.scrollWidth - window.innerWidth
  if (over > 0) {
    const widest = [...document.querySelectorAll('main *')].filter((el) => el.getBoundingClientRect().right > window.innerWidth + 1).slice(0, 3)
      .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]}`)
    found.push(`scrolls sideways by ${over}px (${widest.join(', ')})`)
  }
  const key = document.body.innerText.match(/\b[a-z][A-Za-z]+\.(?:[A-Za-z]+\.)+[A-Za-z_]+\b/)
  if (key && !/example\.com|ivyevents|localhost/.test(key[0])) found.push(`untranslated key ${key[0]}`)
  for (const el of document.querySelectorAll('main button, main a, main [role="alert"], main label')) {
    const box = el.getBoundingClientRect()
    const style = getComputedStyle(el)
    if (!box.width || style.visibility === 'hidden' || el.closest('[aria-hidden="true"]')) continue
    // Shortened with the whole text beside it, as in a calendar's day, is not cut.
    if (style.overflowX === 'hidden' && !el.title && el.scrollWidth > el.clientWidth + 1) found.push(`cut off: "${el.innerText.trim().slice(0, 40)}"`)
    if (el.matches('button, a') && !(el.innerText.trim() || el.getAttribute('aria-label') || el.getAttribute('title') || el.querySelector('img[alt]:not([alt=""]), svg title'))) found.push(`no name: ${el.outerHTML.slice(0, 90)}`)
  }
  // A row of buttons that hides its last one.
  for (const el of document.querySelectorAll('main [role="group"]')) {
    if (getComputedStyle(el).overflowX === 'hidden' && el.scrollWidth > el.clientWidth + 1) found.push(`buttons cut off: "${el.innerText.trim().slice(0, 40)}"`)
  }
  for (const el of document.querySelectorAll('main input:not([type=hidden]), main select, main textarea')) {
    if (!el.getBoundingClientRect().width || el.closest('[aria-hidden="true"]')) continue
    if (!(el.labels?.length || el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.title)) found.push(`field without a label: ${el.outerHTML.slice(0, 90)}`)
  }
  return found
})

for (const width of [360, 768, 1440]) {
  for (const lang of ['mk', 'sq', 'en']) {
    test(`every screen of the agency reads whole at ${width}px in ${lang}`, async ({ page }) => {
      test.setTimeout(180_000)
      await page.setViewportSize({ width, height: 850 })
      const problems = []
      page.on('pageerror', (error) => problems.push(`error: ${error.message}`))
      page.on('console', (line) => { if (/\[intlify\] Not found/.test(line.text())) problems.push(`missing text: ${line.text().slice(0, 140)}`) })
      await stub(page)
      await signIn(page, { userId: OWNER, eventId: EVENT, lang, roles: ['AGENCY'] })
      for (const screen of [...AGENCY.map((one) => `agency/${one}`), ...OF_EVENT.map((one) => `dashboard/events/${one}`)]) {
        await page.goto(`/${lang}/${screen}`)
        await expect(page.locator('main').first()).toBeVisible()
        await page.waitForLoadState('networkidle')
        if (!page.url().includes(screen)) problems.push(`${screen}: landed on ${page.url()}`)
        if (await page.getByRole('button', { name: /Обиди се повторно|Try again|Retry|Provo përsëri|Provoni përsëri/ }).count()) problems.push(`${screen}: did not load`)
        if (/events\/overview|agency\/events/.test(screen)) {
          const said = await page.locator('main').innerText()
          if (!/\b12\b/.test(said) || /\b11 (јун|qer|Jun)|Jun(e)? 11\b/.test(said)) problems.push(`${screen}: not the event's day`)
        }
        problems.push(...(await complaints(page)).map((what) => `${screen}: ${what}`))
        if (process.env.SHOTS && lang === 'sq') await page.screenshot({ path: `${process.env.SHOTS}/ag127-${width}-${screen.replaceAll('/', '-')}.png`, fullPage: true })
      }
      expect([...new Set(problems)]).toEqual([])
    })
  }
}

/** Tab until the focus is on what is looked for, as somebody without a mouse would. */
async function tabTo(page, target, limit = 90) {
  for (let i = 0; i < limit; i++) {
    if (await target.evaluate((el) => el === document.activeElement, null, { timeout: 400 }).catch(() => false)) return
    await page.keyboard.press('Tab')
  }
  throw new Error(`the keyboard never reached ${target}`)
}

test('from signing in to a seated guest without a mouse, and the day stays the event’s', async ({ page }) => {
  test.setTimeout(90_000)
  const seated = await stub(page)
  await page.goto('/mk/auth/login?audience=agency')
  await tabTo(page, page.locator('input[type="email"]'))
  await page.keyboard.type('agency@example.com')
  await tabTo(page, page.locator('input[type="password"]'))
  await page.keyboard.type('a-test-password')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/mk\/agency\/dashboard/)

  await tabTo(page, page.locator('a[href$="/agency/events"]').first())
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/mk\/agency\/events/)
  await expect(page.locator('main')).toContainText(/12\.\s?0?6\.2099|12 јуни 2099|12 јун/)
  await tabTo(page, page.locator('main').getByRole('link', { name: new RegExp(NAME) }).or(page.locator('main').getByRole('button', { name: new RegExp(NAME) })).first())
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/dashboard\/events\/overview/)

  await tabTo(page, page.locator('a[href*="/events/guests"]').first())
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/events\/guests/)
  const add = page.locator('main').getByRole('button', { name: /Додади гостин/ }).first()
  await tabTo(page, add)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(add).toBeFocused()
  // A status is a word, not only a colour.
  await expect(page.locator('main')).toContainText('Марко Петров')
  await expect(page.locator('main')).toContainText(/Не доаѓа|Одбиен|Откажа/)

  await tabTo(page, page.locator('a[href*="/events/tables"]').first())
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/events\/tables/)
  await tabTo(page, page.getByRole('tab', { name: 'План на сала' }))
  await page.keyboard.press('Enter')
  await tabTo(page, page.locator('[data-guest-id="g-1"]'))
  await page.keyboard.press('Enter')
  await tabTo(page, page.locator('#move-target'))
  await page.keyboard.press('ArrowDown')
  await expect(page.locator('#move-target')).toHaveValue('t-1')
  await tabTo(page, page.getByRole('button', { name: 'Премести' }))
  await page.keyboard.press('Enter')
  await expect.poll(() => seated.length).toBe(1)
})
