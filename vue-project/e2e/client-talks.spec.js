/* global process, Buffer */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** Who will read is said before it is sent; what comes back counts as unread until it is opened (AG-78). */
const USER = '11111111-1111-1111-1111-111111111111'
const message = (more) => ({ id: 'm-1', fromClient: false, mine: false, author: 'Ана', body: 'Како ви се чини?', fileName: null, fileSize: null, at: '2026-12-31T09:00:00Z', ...more })
const head = (more) => ({ id: 'k-1', kind: 'OFFER', title: 'Целосна организација', people: [{ spaceId: 's-1', name: 'Мира' }], team: ['Ана', 'Бојан'], unread: false, lastAt: '2026-12-31T09:00:00Z', ...more })

async function prepare(page, width, answer) {
  await page.setViewportSize({ width, height: 900 })
  await page.route('**/v1/api/**', async (route) => {
    const request = route.request()
    const own = answer(new URL(request.url()).pathname.replace('/v1/api', ''), request)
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
  test(`the agency starts a conversation knowing who reads it, and takes a person out (${width})`, async ({ page }) => {
    let started
    let people = head().people
    await prepare(page, width, (path, request) => {
      if (path === '/crm/clients/mira/talks' && request.method() === 'POST') {
        started = request.postDataJSON()
        return { talk: head(), messages: [message({ mine: true })] }
      }
      if (path === '/crm/clients/mira/talks') {
        const offer = { kind: 'OFFER', itemId: 'l-1', title: 'Целосна организација', team: ['Ана', 'Бојан'] }
        return { talks: [], starts: [
          { spaceId: 's-1', name: 'Мира', about: 'e-1', event: 'Свадба', topics: [offer, { kind: 'PROGRAMME', itemId: null, title: 'Свадба', team: ['Ана'] }] },
          { spaceId: 's-2', name: 'Иван', about: 'e-1', event: 'Свадба', topics: [offer] },
        ] }
      }
      if (path === '/crm/client-talks/k-1/people/s-1') { people = []; return { talk: head({ people }), messages: [message({ mine: true })] } }
      if (path === '/crm/client-talks/k-1') return { talk: head({ people }), messages: [message({ mine: true })] }
      if (path === '/crm/clients/mira/spaces') return []
      if (path === '/crm/clients/mira/contracts') return { contracts: [], offers: [] }
      if (path === '/crm/clients/mira') return { id: 'mira', kind: 'PERSON', name: 'Мира', notes: null, matches: [], requests: [], contacts: [], events: [] }
      if (path === '/crm/leads') return []
      if (path === '/me/privileges') return [{ type: 'AGENCY', owner: true, privileges: ['agency:dashboard', 'agency:crm', 'agency:crm-edit', 'agency:finance'] }]
      if (path === '/crm/clients') return [{ id: 'mira', name: 'Мира', kind: 'PERSON', contacts: [], requests: 0, events: 0 }]
      return null
    })
    await signIn(page, { userId: USER, eventId: 'none', roles: ['AGENCY'] })
    await page.goto('/mk/agency/pipeline?view=clients&client=mira')
    await page.getByTestId('talk-new').click()
    const readers = page.getByTestId('talk-readers')
    await expect(readers).toContainText('Мира, Иван, Ана, Бојан')
    await page.getByLabel('Иван').uncheck()
    await expect(readers).toContainText('Мира, Ана, Бојан')
    await page.getByTestId('talk-first').fill('Како ви се чини?')
    await page.getByTestId('client-talks').scrollIntoViewIfNeeded()
    await shot(page, `talk-start-${width}`)
    await page.getByTestId('talk-start').click()
    await expect(page.getByTestId('talk-message')).toHaveCount(1)
    expect(started).toEqual({ people: ['s-1'], kind: 'OFFER', itemId: 'l-1', body: 'Како ви се чини?' })
    await page.getByTestId('talk-remove').click()
    await page.locator('[role=dialog], [role=alertdialog]').filter({ hasText: 'повеќе нема да го гледа' }).last().getByRole('button', { name: 'Отстрани: Мира' }).click()
    await expect(page.getByTestId('talk-thread')).toContainText('Никој од клиентот повеќе не го чита')
    await expect(page.getByTestId('talk-body')).toHaveCount(0)
    expect(await fits(page)).toBe(true)
  })

  test(`the client reads and answers with a file; a conversation they left closes (${width})`, async ({ page }) => {
    const messages = [message()]
    let seen
    let out = false
    await prepare(page, width, (path, request) => {
      if (path === '/client-spaces') return [{ id: 's-1', title: 'Свадба', date: null, agency: 'Бела' }]
      if (path === '/client-spaces/s-1') return { id: 's-1', title: 'Свадба', date: null, cancelled: false, level: 'VIEW', until: null, organizer: null, agency: { name: 'Бела', phone: null, email: null }, tasks: [], documents: [], offers: [], approvals: [] }
      if (path === '/client-spaces/s-1/talks') return out ? [] : [head({ unread: !seen, people: [{ spaceId: null, name: 'Мира' }] })]
      if (out && path.startsWith('/client-spaces/s-1/talks/')) return { status: 404, body: JSON.stringify({ success: false, message: 'Не е најдено' }) }
      if (path.includes('/seen/')) { seen = path; return null }
      if (path.endsWith('/messages')) {
        expect(request.postData()).toContain('plan.pdf')
        messages.push(message({ id: 'm-2', fromClient: true, mine: true, author: 'Мира', body: 'Одлично', fileName: 'plan.pdf' }))
      }
      return path.includes('/talks/k-1') ? { talk: head(), messages } : null
    })
    await signIn(page, { userId: USER, eventId: 'none', roles: ['USER'] })
    await page.goto('/mk/shared/s-1')
    const card = page.getByTestId('space-talks')
    await expect(card).toContainText('1 непрочитан разговор')
    await card.getByTestId('talk').getByRole('button').first().click()
    await expect(card).not.toContainText('непрочитан')
    expect(seen).toBe('/client-spaces/s-1/talks/k-1/seen/m-1')
    await page.getByTestId('talk-body').fill('Одлично')
    await card.locator('input[type=file]').setInputFiles({ name: 'plan.pdf', mimeType: 'application/pdf', buffer: Buffer.from("x") })
    await page.getByTestId('talk-send').click()
    await expect(page.getByTestId('talk-message')).toHaveCount(2)
    await expect(page.getByTestId('talk-body')).toHaveValue('')
    await shot(page, `talk-client-${width}`)
    expect(await fits(page)).toBe(true)
    out = true
    await page.getByTestId('talk-body').fill('Уште нешто')
    await page.getByTestId('talk-send').click()
    await expect(card).toHaveCount(0)
  })
}
