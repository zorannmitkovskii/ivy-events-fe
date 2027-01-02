/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** After signing in, the first screen says which space this is and what to do next (UI-08). */
const USER = '12121212-1212-1212-1212-121212121212'
const EVENT = '34343434-3434-3434-3434-343434343434'
const LONG = 'Александра-Магдалена и Константин-Александар Поповски-Стојановски'
const day = (ahead) => new Date(Date.now() + ahead * 86400000).toISOString().slice(0, 10)
const event = (over) => ({
  id: EVENT, name: LONG, categoryType: 'WEDDING', status: 'DRAFT', lang: 'mk', date: null, location: null,
  invitation: { invitationName: 'invitations/coastal-breeze' }, ...over,
})
const row = {
  eventId: EVENT, name: LONG, categoryType: 'WEDDING', status: 'ACTIVE', date: day(9), daysUntil: 9, location: 'Скопје', client: LONG,
  lead: { id: USER, name: 'Ивана Ристеска' }, myRole: null, tasksTotal: 11, tasksDone: 3, overdueTasks: 8, myOverdueTasks: null,
  guestCount: 30, confirmedCount: 21, declinedCount: 4, awaitingCount: 5, responseRate: 83, plannedBudget: 520000, spentBudget: 375440,
  vendorsAwaiting: 1, nextStep: { title: 'Потврди го кетерингот', dueAt: `${day(-2)}T12:00:00` },
}
const agency = (active) => ({
  viewer: 'OWNER', today: day(0), rangeDays: 7, riskWindowDays: 30,
  kpis: { events: active ? 1 : 0, drafts: 0, activeEvents: active ? 1 : 0, activeEventsSoon: active ? 1 : 0, overdueTasks: active ? 8 : 0, awaitingRsvp: 5, vendorsAwaiting: 1, vendorsAwaitingEvents: 1, overBudgetEvents: 0 },
  attention: active ? [{ eventId: EVENT, eventName: LONG, kind: 'TASKS', count: 8, daysUntil: 9, lead: row.lead, subjects: [] }] : [],
  deadlines: active ? [{ date: day(9), kind: 'EVENT_DAY', title: LONG, eventId: EVENT, eventName: LONG, assignee: null }] : [],
  events: active ? [row] : [], vendorDecisions: [],
  team: { members: [{ id: USER, name: 'Ивана Ристеска', activeEvents: 1, tasksThisWeek: 0, overdueTasks: 8 }], unassignedOverdue: 0 },
  budget: { planned: 520000, spent: 375440, overBudgetEvents: 0, events: [] },
})
const vendor = (active) => ({
  vendor: { approvalStatus: active ? 'APPROVED' : 'DRAFT' },
  kpis: { newInquiries: active ? 1 : 0, awaitingReply: 0, upcomingEngagements: 0, micrositePublished: active },
  activities: active
    ? [{ kind: 'INQUIRY_NEW', inquiryId: 'i-1', name: LONG, date: day(60) }]
    : [{ kind: 'PROFILE_INCOMPLETE', name: null, date: null }],
  upcoming: [], readiness: { percent: active ? 100 : 20, items: [] },
})
const VENDOR_ALL = ['overview', 'inquiries', 'quotes', 'calendar', 'profile', 'settings', 'team', 'bookings'].map((one) => `vendor:${one}`)
const AGENCY_ALL = ['dashboard', 'events', 'crm', 'calendar', 'tasks', 'team', 'vendors', 'reports', 'settings'].map((one) => `agency:${one}`)

/** `says` names the space and what is in it, `next` is the one step to take. */
const PANELS = {
  'user-empty': { roles: ['USER'], path: '/mk/dashboard/events/overview', event: event(), says: [LONG.split(' ')[0], 'Поканата уште не е објавена'], next: '[data-testid="publish-cta"]' },
  'user-active': { roles: ['USER'], path: '/mk/dashboard/events/overview', event: event({ status: 'ACTIVE', date: day(40) }), says: [LONG.split(' ')[0]], next: '[data-testid="setup-checklist"] a' },
  'vendor-empty': { roles: ['VENDOR'], path: '/mk/vendor/home', says: ['Студио Ехо', 'Дополни го профилот'], next: '[data-testid="home-next"]' },
  'vendor-active': { roles: ['VENDOR'], path: '/mk/vendor/home', says: ['Студио Ехо'], next: '[data-testid="home-next"]' },
  'agency-empty': { roles: ['AGENCY', 'USER'], path: '/mk/agency/dashboard', says: ['Табла на агенцијата'], next: '[data-testid="new-event"]' },
  'agency-active': { roles: ['AGENCY', 'USER'], path: '/mk/agency/dashboard', says: [LONG.split(' ')[0], 'Ивана'], next: '[data-testid="new-event"]' },
}

async function open(page, name, width, theme) {
  const panel = PANELS[name]
  const active = name.endsWith('active')
  await page.setViewportSize({ width, height: width < 500 ? 844 : 900 })
  await signIn(page, { userId: USER, eventId: panel.event ? EVENT : 'none', roles: panel.roles, email: 'ana@example.com' })
  await page.addInitScript((chosen) => { localStorage.setItem('cookie_consent', 'rejected'); localStorage.setItem('ivy-theme', chosen); localStorage.setItem('theme', chosen) }, theme)
  await page.route('**/v1/api/**', (route) => {
    const at = new URL(route.request().url()).pathname.replace('/v1/api', '')
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
    const ok = (data) => json({ success: true, data })
    if (at === `/events/${EVENT}`) return json(panel.event)
    if (at === '/events/workspace') return json([])
    if (at === '/vendor-portal/me') return json({ vendorId: 'v-1', slug: 'eho', name: 'Студио Ехо', type: 'PHOTOGRAPHY', capabilities: ['CALENDAR', 'GALLERY'], approvalStatus: active ? 'APPROVED' : 'DRAFT' })
    if (at === '/me/privileges') return ok(name.startsWith('vendor') ? [{ type: 'VENDOR', owner: true, privileges: VENDOR_ALL }] : name.startsWith('agency') ? [{ type: 'AGENCY', owner: true, privileges: AGENCY_ALL }] : [])
    if (at === '/vendor-portal/home') return ok(vendor(active))
    if (at === '/analytics/agency/home') return ok(agency(active))
    return ok(null)
  })
  await page.goto(panel.path)
}

for (const name of Object.keys(PANELS)) {
  for (const [width, theme] of [[390, 'light'], [390, 'dark'], [1440, 'light'], [1440, 'dark']]) {
    test(`${name} at ${width} px, ${theme}`, async ({ page }) => {
      const { says, next } = PANELS[name]
      await open(page, name, width, theme)
      const step = page.locator(next).first()
      await expect(step).toBeVisible()
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(400)
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/panel-${name}-${width}-${theme}.png` })
      expect((await step.innerText()).trim().length).toBeGreaterThan(3)
      await expect(step).toBeInViewport({ ratio: 1 })
      for (const text of says) {
        const place = page.locator('main, .main, body').first().getByText(text).filter({ visible: true }).first()
        await expect(place).toBeInViewport()
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1)
      // Nothing lies over the step.
      expect(await step.evaluate((el) => { const b = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)) })).toBe(true)
    })
  }
}

test('the couple\'s banner reads in the dark theme, and says one event\'s state', async ({ page }) => {
  await open(page, 'user-active', 390, 'dark')
  const banner = page.locator('.hero-banner')
  await expect(banner.locator('.pill-status')).toHaveText('Активен')
  // The ground stays dark in both themes: the letters on it are always light.
  const grounds = await banner.evaluate((el) => [...getComputedStyle(el).backgroundImage.matchAll(/rgb\((\d+), (\d+), (\d+)\)/g)].map(([, r, g, b]) => Number(r) + Number(g) + Number(b)))
  expect(grounds.length).toBe(3)
  expect(Math.max(...grounds)).toBeLessThan(320)
})
