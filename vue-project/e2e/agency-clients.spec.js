/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** AG-68: one client with several requests, events and people. */

const person = (id, name, more = {}) => ({ id, name, role: null, email: null, phone: null, ...more })
const request = (id, name, more = {}) => ({ id, name, stage: 'INQUIRY', nextAction: 'Јави се', nextActionAt: '2099-01-01', ...more })

const cards = () => ({
  alfa: {
    id: 'alfa', kind: 'COMPANY', name: 'Алфа ДОО', notes: 'Плаќаат на 30 дена.',
    contacts: [person('mira', 'Мира Јовановска', { role: 'Маркетинг', phone: '070 111 222', email: 'mira@alfa.mk' }), person('saso', 'Сашо Илиев', { role: 'Финансии', email: 'saso@alfa.mk' })],
    requests: [
      { at: '2026-10-01T10:00:00Z', request: request('r1', 'Новогодишна забава', { clientId: 'alfa', clientName: 'Алфа ДОО', contactName: 'Мира Јовановска' }) },
      { at: '2025-03-01T10:00:00Z', request: request('r2', 'Семинар', { stage: 'WON', clientId: 'alfa', clientName: 'Алфа ДОО' }) },
    ],
    events: [
      { id: 'e2', name: 'Јубилеј 20 години', date: '2026-05-10', status: 'COMPLETED', cancelled: false, open: true },
      { id: 'e1', name: 'Семинар', date: '2025-06-01', status: 'COMPLETED', cancelled: false, open: false },
    ],
  },
  alfa2: {
    id: 'alfa2', kind: 'PERSON', name: 'Алфа', notes: null,
    contacts: [person('mira2', 'Мира', { phone: '+38970111222' })],
    requests: [{ at: '2026-11-01T10:00:00Z', request: request('r3', 'Тимбилдинг', { clientId: 'alfa2', clientName: 'Алфа' }) }],
    events: [],
  },
})

async function stub(page) {
  const state = { cards: cards(), sent: [] }
  const both = () => Boolean(state.cards.alfa2)
  const matchOf = (card) => ({ id: card.id, kind: card.kind, name: card.name, requests: card.requests.length, by: ['PHONE'], contacts: card.contacts })
  const full = (card) => ({ ...card, matches: both() ? [matchOf(state.cards[card.id === 'alfa' ? 'alfa2' : 'alfa'])] : [] })

  await page.route('**/v1/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace('/v1/api', '')
    const method = route.request().method()
    const body = method === 'GET' ? null : JSON.parse(route.request().postData() || 'null')
    const wrapped = (data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, message: null, data }) })
    if (path.startsWith('/crm/') && method !== 'GET') state.sent.push({ path, method, body })

    if (path === '/crm/leads' && method === 'GET') return wrapped(Object.values(state.cards).flatMap((card) => card.requests.map((one) => one.request)))
    if (path === '/crm/leads') return wrapped(request('new', body.name))
    if (path === '/crm/clients') {
      return wrapped(Object.values(state.cards).map((card) => ({
        id: card.id, kind: card.kind, name: card.name, contacts: card.contacts, requests: card.requests.length,
        events: card.events.length, lastAt: card.requests[0].at, mayBeTwo: both(),
      })))
    }
    if (path === '/crm/clients/matches') return wrapped(body.phone ? [matchOf(state.cards.alfa)] : [])
    if (path === '/crm/clients/alfa/merge') {
      const { alfa, alfa2 } = state.cards
      state.cards = { alfa: { ...alfa, contacts: [...alfa.contacts, ...alfa2.contacts], requests: [...alfa2.requests, ...alfa.requests] } }
      return wrapped(full(state.cards.alfa))
    }
    if (path === '/crm/clients/alfa/contacts') {
      state.cards.alfa.contacts.push({ id: 'new', ...body })
      return wrapped(full(state.cards.alfa))
    }
    if (path === '/crm/clients/alfa/events') return wrapped(request('won', body.name, { stage: 'WON', convertedEventId: 'e9' }))
    const card = state.cards[path.replace('/crm/clients/', '')]
    if (card) return wrapped(full(card))
    return wrapped(null)
  })
  return state
}

const shot = async (page, name) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` })
}

test.beforeEach(async ({ page }) => {
  await signIn(page, { userId: '11111111-1111-1111-1111-111111111111', roles: ['AGENCY', 'USER'] })
})

for (const width of [1280, 375]) {
  test(`the card shows people, requests and events by year (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await stub(page)
    await page.goto('/mk/agency/pipeline')
    await page.getByRole('button', { name: 'Одбивам' }).click()
    await page.getByTestId('tab-clients').click()
    await expect(page.locator('[data-client]')).toHaveCount(2)
    await shot(page, `clients-${width}`)

    await page.getByTestId('clients-search').fill('финансии')
    await expect(page.locator('[data-client]')).toHaveCount(1)
    await page.locator('[data-client=alfa]').click()

    const card = page.locator('.ivy-modal')
    await expect(card.getByText('Маркетинг')).toBeVisible()
    await expect(card.getByTestId('client-events').locator('h5')).toHaveText(['2026', '2025'])
    // Opens only what this person works on.
    await expect(card.getByTestId('client-events').getByRole('link')).toHaveCount(1)
    await page.waitForTimeout(process.env.SHOTS ? 500 : 0)
    await shot(page, `client-card-${width}`)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)

    // The address keeps the card, so coming back from an event finds it.
    await page.reload()
    await expect(card.getByText('Маркетинг')).toBeVisible()
  })

  test(`two cards are joined only after both were seen (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    const state = await stub(page)
    await page.goto('/mk/agency/pipeline?view=clients&client=alfa')
    const dialog = page.locator('.ivy-modal')
    await dialog.getByRole('button', { name: 'Спореди' }).click()

    await expect(dialog.getByTestId('merge-preview')).toContainText('Тимбилдинг')
    await expect(dialog.getByTestId('merge-preview')).toContainText('Јубилеј 20 години')
    await expect(dialog.getByTestId('merge-preview')).toContainText('Картичката „Алфа“ се брише')
    await shot(page, `client-merge-${width}`)
    expect(state.sent).toHaveLength(0)

    await dialog.getByTestId('client-merge').click()
    await expect(dialog.getByTestId('client-matches')).toHaveCount(0)
    await expect(dialog.getByText('Тимбилдинг')).toBeVisible()
    expect(state.sent).toEqual([{ path: '/crm/clients/alfa/merge', method: 'POST', body: { otherId: 'alfa2' } }])
  })
}

test('a known phone offers the client, who is then used and not copied', async ({ page }) => {
  const state = await stub(page)
  await page.goto('/mk/agency/pipeline')
  await page.getByRole('button', { name: /Ново барање|Нов/ }).first().click()
  const dialog = page.locator('.ivy-modal')
  await dialog.locator('input[type=text]').first().fill('Пролетна забава')
  await dialog.locator('#lead-phone').fill('070111222')
  await dialog.locator('#lead-phone').blur()

  await dialog.getByTestId('lead-match').getByRole('button').click()
  await expect(dialog.getByTestId('lead-contact')).toHaveValue('mira')
  await shot(page, 'client-known')
  await dialog.locator('button[type=submit]').click()

  await expect.poll(() => state.sent.at(-1)?.path).toBe('/crm/leads')
  expect(state.sent.at(-1).body).toMatchObject({ name: 'Пролетна забава', clientId: 'alfa', contactId: 'mira' })
  expect(state.sent.at(-1).body).not.toHaveProperty('contactPhone')
})

test('from the card: another person, and a new event for the same client', async ({ page }) => {
  const state = await stub(page)
  await page.goto('/mk/agency/pipeline?view=clients&client=alfa')
  const dialog = page.locator('.ivy-modal')
  await dialog.getByTestId('client-add-person').click()
  await dialog.getByTestId('person-name').fill('Елена')
  await dialog.getByTestId('person-role').fill('Директор')
  await dialog.getByTestId('person-save').click()
  await expect(dialog.getByText('Директор')).toBeVisible()

  await dialog.getByTestId('client-event').click()
  await expect(dialog.getByText('Нов настан за Алфа ДОО')).toBeVisible()
  await shot(page, 'client-new-event')
  await dialog.getByLabel('Назив на настанот').fill('Јубилеј 25')
  await dialog.locator('#nae-type').selectOption({ index: 1 })
  await dialog.locator('#nae-date').fill('2099-05-05')
  await dialog.locator('button[type=submit]').click()

  await expect.poll(() => state.sent.at(-1)?.path).toBe('/crm/clients/alfa/events')
  expect(state.sent.at(-1).body.name).toBe('Јубилеј 25')
})
