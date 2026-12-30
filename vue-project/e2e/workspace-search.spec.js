import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/**
 * The console top-bar search and bell in a real browser (audit items 2 and 8):
 * type, see the hits, press Enter, land on the screen the hit belongs to. The
 * API is stubbed with the shapes the server answers; scope is the backend's
 * integration tests' to prove.
 */

const OWNER = '11111111-1111-1111-1111-111111111111'
const VENDOR_USER = '33333333-3333-3333-3333-333333333333'

const AGENCY_HITS = [
  { kind: 'EVENT', id: 'e-1', title: 'Марија & Филип', subtitle: '2026-10-10 · Скопје', eventId: 'e-1', categoryType: 'WEDDING', status: 'ACTIVE' },
  { kind: 'LEAD', id: 'l-1', title: 'Марија Петрова', subtitle: 'maria@example.com', eventId: null, status: 'INQUIRY' },
]

const VENDOR_HITS = [
  { kind: 'INQUIRY', id: 'i-1', title: 'Ивана Петрова', subtitle: 'Свадба · Скопје', eventId: null },
  { kind: 'PACKAGE', id: 'p-1', title: 'Ивана пакет', subtitle: null, eventId: null },
]

const INBOX = {
  items: [{ id: 'n-1', template: 'VENDOR_INQUIRY_RECEIVED', params: { organizerName: 'Ивана Петрова' }, createdAt: new Date().toISOString(), read: false }],
  total: 1,
  unread: 1,
}

const AGENCY_PRIVILEGES = [{ type: 'AGENCY', owner: true, privileges: [
  'agency:dashboard', 'agency:events', 'agency:crm', 'agency:calendar', 'agency:tasks',
  'agency:team', 'agency:vendors', 'agency:reports', 'agency:settings',
] }]

const VENDOR_PRIVILEGES = [{ type: 'VENDOR', owner: true, privileges: [
  'vendor:overview', 'vendor:inquiries', 'vendor:calendar', 'vendor:portfolio', 'vendor:packages',
  'vendor:profile', 'vendor:settings', 'vendor:team',
] }]

const ME = {
  vendorId: 'v-1', slug: 'studio-lumiere', name: 'Studio Lumière', type: 'PHOTOGRAPHY',
  capabilities: ['CALENDAR', 'GALLERY', 'PACKAGES'], approvalStatus: 'APPROVED',
}

let queries = []

async function stubApi(page, privileges) {
  queries = []
  await page.route('**/v1/api/**', async (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname.replace('/v1/api', '')
    const wrapped = (data) => route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ success: true, message: null, data }),
    })
    if (path === '/analytics/agency/search') {
      queries.push(url.searchParams.get('q'))
      return wrapped(AGENCY_HITS)
    }
    if (path === '/analytics/agency/search/recent') {
      return wrapped(url.searchParams.get('refs').split(',').map((ref) => AGENCY_HITS.find((hit) => ref === `${hit.kind}:${hit.id}`)))
    }
    if (path === '/crm/leads') return wrapped([{ id: 'l-0', name: 'Друг клиент', stage: 'INQUIRY' }, { id: 'l-1', name: 'Марија Петрова', stage: 'INQUIRY' }])
    if (path === '/vendor-portal/search') {
      queries.push(url.searchParams.get('q'))
      return wrapped(VENDOR_HITS)
    }
    if (path === '/me/notifications/unread-count') return wrapped({ count: INBOX.unread })
    if (path === '/me/notifications') return wrapped(INBOX)
    if (path === '/vendor-portal/me') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ME) })
    if (path === '/vendor-portal/inbox') return wrapped([])
    if (path === '/me/privileges') return wrapped(privileges)
    return wrapped(null)
  })
}

test('agency: typing finds a client, Enter opens the pipeline', async ({ page }) => {
  await stubApi(page, AGENCY_PRIVILEGES)
  await signIn(page, { userId: OWNER, eventId: 'none', lang: 'en', roles: ['AGENCY', 'USER'] })
  await page.goto('/en/agency/tasks')

  const box = page.getByRole('combobox', { name: 'Search events, clients, team…' })
  await box.fill('мари')

  const list = page.getByRole('listbox')
  await expect(list.getByRole('option')).toHaveCount(2)
  await expect(list).toContainText('Events')
  await expect(list).toContainText('Clients')
  expect(queries).toEqual(['мари'])

  await box.press('ArrowDown')
  await box.press('Enter')
  await expect(page).toHaveURL(/\/en\/agency\/pipeline\?lead=l-1$/)
  await expect(list).toHaveCount(0)
  // That very client, not only the page it is on.
  await expect(page.locator('.linked-row')).toContainText('Марија Петрова')
  await expect(page.locator('.linked-row')).toBeFocused()

  await box.click()
  await expect(list).toContainText('Recently opened')
  await expect(list.getByRole('option')).toHaveCount(1)
})

test('agency: on a phone the search opens from the header (AG-45)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await stubApi(page, AGENCY_PRIVILEGES)
  await signIn(page, { userId: OWNER, eventId: 'none', lang: 'en', roles: ['AGENCY', 'USER'] })
  await page.goto('/en/agency/tasks')

  await page.getByRole('button', { name: 'Search events, clients, team…' }).click()
  await page.locator('.wsearch-input').fill('мари')
  await expect(page.locator('.wsearch-option')).toHaveCount(2)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  await page.screenshot({ path: 'test-results/search-360.png' })
  await page.locator('.wsearch-option').nth(1).click()
  await expect(page.locator('.linked-row')).toContainText('Марија Петрова')
})

test('agency: an event hit selects the event and opens its workspace', async ({ page }) => {
  await stubApi(page, AGENCY_PRIVILEGES)
  await signIn(page, { userId: OWNER, eventId: 'none', lang: 'en', roles: ['AGENCY', 'USER'] })
  await page.goto('/en/agency/pipeline')

  const box = page.getByRole('combobox', { name: 'Search events, clients, team…' })
  await box.fill('марија')
  await expect(page.locator('.wsearch-option')).toHaveCount(2)
  await box.press('Enter')

  await expect(page).toHaveURL(/\/en\/dashboard\/events\/overview/)
})

test('vendor: an inquiry hit opens that inquiry in the inbox, and the bell rings without an event', async ({ page }) => {
  await stubApi(page, VENDOR_PRIVILEGES)
  await signIn(page, { userId: VENDOR_USER, eventId: 'none', lang: 'en', roles: ['VENDOR', 'USER'] })
  await page.goto('/en/vendor/packages')

  await page.getByRole('button', { name: 'Notifications' }).click()
  await expect(page.locator('.wbell-list')).toContainText('New inquiry from Ивана Петрова')
  await page.keyboard.press('Escape')

  const box = page.getByRole('combobox', { name: 'Search enquiries, quotes, messages…' })
  await box.fill('ивана')
  await expect(page.locator('.wsearch-option')).toHaveCount(2)
  await box.press('Enter')

  await expect(page).toHaveURL(/\/en\/vendor\/inbox\?inquiry=i-1$/)
})
