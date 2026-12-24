import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/**
 * TD-06 §6 / §10 — the ways into the invitation editor.
 *
 * A link may name the section to open (`?section=<key>`): in the side list on
 * a computer, in the bottom sheet on a phone; an unknown key leaves the list.
 * "Уреди покана" on the dashboard goes straight into the editor of the
 * event's invitation (the design picker only while there is none). The
 * menu's Programme / Story / Details pages and the settings only show what is
 * in the invitation, with "Уреди во поканата". Someone the server refuses an
 * edit sees the invitation as a preview with a note.
 */

const USER = '12121212-1212-1212-1212-121212121212'
const EVENT = '34343434-3434-3434-3434-343434343434'
const json = (body, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })

const EVENT_BODY = {
  id: EVENT, name: 'Ана & Марко', categoryType: 'WEDDING', status: 'DRAFT', lang: 'mk', date: '2027-06-12',
  location: { name: 'Охрид', addressLine: 'Кеј Македонија 1' },
  invitation: { invitationName: 'invitations/coastal-breeze' },
}

async function stubApi(page, { event = EVENT_BODY, full } = {}) {
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route('**/v1/api/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith(`/events/${EVENT}`) && route.request().method() === 'GET') return route.fulfill(json(event))
    if (path.endsWith('/events/workspace')) return route.fulfill(json([]))
    if (path.endsWith('/agendas')) return route.fulfill(json([{ id: 'a-1', type: 'CEREMONY', time: '17:00', visibility: 'PUBLIC' }]))
    if (path.endsWith('/our-stories/with-images')) return route.fulfill(json({ stories: [{ id: 's-1', title: 'Првата средба', description: 'Во Охрид.' }], images: [] }))
    if (path.includes('/event-details')) return route.fulfill(json([{ id: 'd-1', type: 'CEREMONY', date: '2027-06-12', time: '17:00' }]))
    if (full && path.endsWith(`/events/full/${EVENT}`)) return full(route)
    return route.fulfill(json({ success: true, data: null }))
  })
  await page.route('**/public/invitation-templates/category/**', (route) => route.fulfill(json([])))
  await page.route('**/public/invitation-page/**', (route) => route.fulfill(json({
    event: { coupleNames: { bride: 'Ана', groom: 'Марко' }, eventCategory: 'WEDDING', timezone: 'Europe/Skopje' },
    agenda: [{ id: 'a-1', agendaType: 'CEREMONY', time: '17:00' }],
    ourStory: [], weddingDetails: [], ourStoryImages: [], collageImages: [],
  })))
}

const editorUrl = (lang, section) =>
  `/${lang}/invitations/coastal-breeze?edit=true&eventId=${EVENT}${section ? `&section=${section}` : ''}`

test.describe('desktop', () => {
  test.use({ viewport: { width: 1400, height: 900 } })

  test('a link with section=agendaList opens the programme in the side list, once', async ({ page }) => {
    await stubApi(page)
    await signIn(page, { userId: USER, eventId: EVENT, lang: 'en', roles: ['USER'] })
    await page.goto(editorUrl('en', 'agendaList'))
    const sidebar = page.locator('aside.edit-sidebar')
    await expect(sidebar.locator('[data-open-section="agendaList"]')).toBeVisible()
    await expect(sidebar.locator('[data-open-section="agendaList"]')).toContainText('Programme')
    // Used once: the address no longer carries it.
    await expect(page).not.toHaveURL(/section=/)
    await expect(page).toHaveURL(new RegExp(`eventId=${EVENT}`))
  })

  test('an unknown section leaves the editor on its list', async ({ page }) => {
    await stubApi(page)
    await signIn(page, { userId: USER, eventId: EVENT, lang: 'en', roles: ['USER'] })
    await page.goto(editorUrl('en', 'nonsense'))
    const sidebar = page.locator('aside.edit-sidebar')
    await expect(sidebar.locator('[data-section-trigger="agendaList"]')).toBeVisible()
    await expect(page).not.toHaveURL(/section=/)
    await expect(sidebar.locator('[data-open-section]')).toHaveCount(0)
  })

  test('"Уреди покана" goes into the editor of the invitation, with the event', async ({ page }) => {
    await stubApi(page)
    await signIn(page, { userId: USER, eventId: EVENT, roles: ['USER'] })
    await page.goto('/mk/dashboard/events/settings')
    const top = page.getByTestId('top-edit-invitation')
    await expect(top).toHaveText('Уреди покана')
    await expect(top).toHaveAttribute('href', `/mk/invitations/coastal-breeze?edit=true&eventId=${EVENT}`)
    await top.click()
    await expect(page).toHaveURL(new RegExp(`/mk/invitations/coastal-breeze\\?edit=true&eventId=${EVENT}`))
    await expect(page.locator('aside.edit-sidebar')).toBeVisible()
  })

  test('"Уреди покана" without an invitation yet goes to the choice of design', async ({ page }) => {
    await stubApi(page, { event: { ...EVENT_BODY, invitation: null } })
    await signIn(page, { userId: USER, eventId: EVENT, roles: ['USER'] })
    await page.goto('/mk/dashboard/events/settings')
    const top = page.getByTestId('top-edit-invitation')
    await expect(top).toHaveAttribute('href', '/mk/dashboard/events/invitations?from=dashboard')
    await top.click()
    await expect(page).toHaveURL(/\/mk\/dashboard\/events\/invitations/)
  })

  test('the settings have no invitation tabs; the names, date and place are read only there', async ({ page }) => {
    await stubApi(page)
    await signIn(page, { userId: USER, eventId: EVENT, roles: ['USER'] })
    await page.goto('/mk/dashboard/events/settings')
    await expect(page.getByTestId('settings-readonly')).toBeVisible()
    for (const tab of ['Агенда', 'Програма', 'Нашата приказна', 'Колаж фотографии', 'Детали за свадба']) {
      await expect(page.getByRole('button', { name: tab, exact: true })).toHaveCount(0)
    }
    await expect(page.locator('.tabs-bar')).toHaveCount(0)
    await expect(page.locator('#s-name')).toHaveCount(0)
    await expect(page.getByTestId('settings-location')).toContainText('Охрид')
    await page.getByTestId('settings-edit-in-invitation').click()
    await expect(page).toHaveURL(new RegExp(`/mk/invitations/coastal-breeze\\?edit=true&eventId=${EVENT}`))
    await expect(page.locator('aside.edit-sidebar [data-open-section="info"]')).toBeVisible()
  })

  for (const [path, section] of [['our-story', 'story'], ['wedding-details', 'details'], ['agenda', 'agendaList']]) {
    test(`the ${path} page only shows the invitation's content and leads to section=${section}`, async ({ page }) => {
      await stubApi(page)
      await signIn(page, { userId: USER, eventId: EVENT, roles: ['USER'] })
      await page.goto(`/mk/dashboard/events/${path}`)
      const view = page.getByTestId(`preview-${section}`)
      await expect(view.getByTestId('edit-in-invitation')).toHaveAttribute('href', editorUrl('mk', section))
      await expect(view.locator('[data-testid$="-row"]').first()).toBeVisible()
      await expect(view.getByRole('button')).toHaveCount(0)
      await expect(view.locator('input, select, textarea')).toHaveCount(0)
    })
  }

  test('without the right to edit, the note is there as soon as the editor opens (my-access)', async ({ page }) => {
    await stubApi(page)
    await page.route(`**/v1/api/events/${EVENT}/my-access`, (route) => route.fulfill(json({ canEditInvitation: false, scopes: ['event:read'] })))
    await signIn(page, { userId: USER, eventId: EVENT, lang: 'mk', roles: ['USER'] })
    await page.goto(editorUrl('mk', 'info'))
    await expect(page.getByTestId('editor-no-rights')).toHaveText('Немате право да ја уредувате поканата', { timeout: 10000 })
    await expect(page.locator('aside.edit-sidebar')).toHaveCount(0)
  })

  test('with the right to edit, the editor opens as usual', async ({ page }) => {
    await stubApi(page)
    await page.route(`**/v1/api/events/${EVENT}/my-access`, (route) => route.fulfill(json({ canEditInvitation: true, scopes: ['event:read', 'event:write'] })))
    await signIn(page, { userId: USER, eventId: EVENT, lang: 'mk', roles: ['USER'] })
    await page.goto(editorUrl('mk', 'info'))
    await expect(page.locator('aside.edit-sidebar [data-info-field="brideName"]')).toBeVisible()
    await expect(page.getByTestId('editor-no-rights')).toHaveCount(0)
  })

  test('someone the server refuses an edit sees the invitation as a preview, with a note', async ({ page }) => {
    await stubApi(page, { full: (route) => route.fulfill(json({ success: false, message: 'Forbidden' }, 403)) })
    await signIn(page, { userId: USER, eventId: EVENT, lang: 'mk', roles: ['USER'] })
    await page.goto(editorUrl('mk', 'info'))
    const sidebar = page.locator('aside.edit-sidebar')
    await sidebar.locator('[data-info-field="brideName"]').fill('Ема')
    await expect(page.getByTestId('editor-no-rights')).toHaveText('Немате право да ја уредувате поканата', { timeout: 10000 })
    await expect(sidebar).toHaveCount(0)
    await expect(page.locator('.section-edit-btn:visible')).toHaveCount(0)
  })
})

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('a link with section=story opens the story in the bottom sheet', async ({ page }) => {
    await stubApi(page)
    await signIn(page, { userId: USER, eventId: EVENT, lang: 'en', roles: ['USER'] })
    await page.goto(editorUrl('en', 'story'))
    const sheet = page.getByTestId('mobile-sheet')
    await expect(sheet).toBeVisible()
    await expect(sheet.locator('[data-open-section="ourStoryList"]')).toBeVisible()
    await expect(page).not.toHaveURL(/section=/)
  })
})
