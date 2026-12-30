import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/**
 * What a plain USER sees (US-01): with no event, with a draft and with an
 * active event, none of them with an agency role. The lists are the record in
 * Docs/ivyevents/US-01-sto-gleda-user.md; a change here is a change there.
 */

const USER = '11111111-1111-1111-1111-111111111111'
const DRAFT = { id: '22222222-2222-2222-2222-222222222222', name: 'Нацрт свадба', status: 'DRAFT', categoryType: 'WEDDING', date: '2027-06-12T16:00:00', invitation: { invitationName: 'coastal-breeze' } }
const ACTIVE = { id: '33333333-3333-3333-3333-333333333333', name: 'Активна свадба', status: 'ACTIVE', categoryType: 'WEDDING', date: '2027-08-21T16:00:00', invitation: { invitationName: 'coastal-breeze' } }

const MENU = ['Преглед', 'Задачи', 'Календар', 'Буџет', 'Инспирации', 'Добавувачи', 'Мени', 'Партнер и тим',
  'Гости', 'Сподели покана', 'Распоред', 'Објави', 'Програма', 'Пријава', 'Придонеси', 'По настанот']
const WITH_GALLERY = MENU.toSpliced(MENU.indexOf('Придонеси'), 0, 'Галерија')

/** The server's answer for an event. Before anything is bought every tool can be tried. */
const NOTHING = { packages: [], hasGallery: false, onSale: [], owned: [], hasPlanning: true, hasManagement: true, hasInvitationExtras: true }
const BASIC = { ...NOTHING, packages: ['INV_BASIC'], hasPlanning: false, hasManagement: false, hasInvitationExtras: false }
const PREMIUM = { ...NOTHING, packages: ['INV_PREMIUM'], hasGallery: true }

async function enter(page, { events = [], open = null, has = NOTHING }) {
  const asked = []
  await page.route('**/v1/api/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace('/v1/api', '')
    asked.push(path)
    const respond = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
    const ok = (data) => respond({ success: true, message: null, data })
    const event = events.find((one) => path === `/events/${one.id}`)
    if (event) return respond(event)
    if (path === '/events') return respond(events)
    if (path === '/events/workspace') return respond(events.map((one) => ({ event: one, pinned: false })))
    if (/^\/events\/[^/]+\/add-ons$/.test(path)) return ok(has)
    if (/\/guests\/page/.test(path)) return ok({ content: [], page: 0, size: 25, totalElements: 0, totalPages: 0 })
    if (/\/guests(\/|$)/.test(path)) return ok([])
    return ok(null)
  })
  await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
  await signIn(page, { userId: USER, eventId: open?.id ?? '', lang: 'mk', roles: ['USER'] })
  await page.goto('/mk/dashboard/events/overview')
  await expect(page.locator('main')).toBeVisible()
  return asked
}

const menu = (page) => page.locator('nav.snav .snav-label').allInnerTexts()

/** Everything that can be pressed in the page itself, as a person reads it. */
async function actions(page) {
  const texts = await page.locator('main').locator('a:visible, button:visible').evaluateAll((all) =>
    all.map((one) => (one.getAttribute('aria-label') || one.textContent || '').trim().replace(/\s+/g, ' ')))
  return [...new Set(texts.filter(Boolean))]
}

const record = (info, name, body) => info.attach(name, { body: JSON.stringify(body, null, 1), contentType: 'application/json' })

test('an empty profile: one way forward, a new event', async ({ page }, info) => {
  await enter(page, {})
  await expect(page.locator('main').getByRole('link', { name: 'Креирај настан' })).toBeVisible()
  await record(info, 'empty', { menu: await menu(page), actions: await actions(page) })
  await page.screenshot({ path: info.outputPath('empty.png'), fullPage: true })
})

for (const [name, event, has, shown] of [['draft', DRAFT, NOTHING, MENU], ['active-basic', ACTIVE, BASIC, MENU], ['active-premium', ACTIVE, PREMIUM, WITH_GALLERY]]) {
  test(`${name}: the event menu, never the agency's approvals, the gallery only when it was bought`, async ({ page }, info) => {
    await enter(page, { events: [DRAFT, ACTIVE], open: event, has })
    await expect(page.locator('.ctx')).toContainText(event.name)
    await expect(page.locator('main .page')).toContainText(event.name)
    await record(info, name, { menu: await menu(page), actions: await actions(page) })
    await page.screenshot({ path: info.outputPath(`${name}.png`), fullPage: true })
    expect(await menu(page)).toEqual(shown)
    await page.getByLabel('Мојата сметка').click()
    await record(info, `${name}-account`, await page.locator('.account .popup button').allInnerTexts())
    await expect(page.getByTestId('top-publish')).toHaveCount(name === 'draft' ? 1 : 0)
  })
}

test('no agency, vendor or admin screen opens for them', async ({ page }) => {
  await enter(page, { events: [ACTIVE], open: ACTIVE })
  for (const path of ['agency/dashboard', 'agency/pipeline', 'admin/users', 'vendor/microsite/preview']) {
    await page.goto(`/mk/${path}`)
    await expect(page).not.toHaveURL(new RegExp(`/mk/${path}`))
  }
})

test('with the lowest package, budget, tasks and seating say which package opens them', async ({ page }) => {
  await enter(page, { events: [ACTIVE], open: ACTIVE, has: BASIC })
  const notice = page.getByTestId('planning-notice').first()
  for (const path of ['budget', 'tasks', 'calendar', 'moodboard', 'tables']) {
    await page.goto(`/mk/dashboard/events/${path}`)
    await expect(notice).toContainText('поголем пакет')
  }
  await page.goto('/mk/dashboard/events/guests')
  await expect(page.locator('main').getByRole('heading').first()).toBeVisible()
  await expect(notice).toHaveCount(0)
})
