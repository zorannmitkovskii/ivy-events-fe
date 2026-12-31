/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/**
 * IVY-503 — the seating editor.
 *
 * <p>What is worth running a browser for: that the keyboard route does the same
 * thing dragging does, that a full table asks instead of assuming, and that
 * somebody else holding the lock leaves the plan readable. None of those can be
 * answered without rendering.
 */

const USER = '11111111-1111-1111-1111-111111111111'
const EVENT = 'aaaaaaaa-0000-0000-0000-000000000001'

const TABLES = [
  { id: 't-1', title: 'Маса 1', maxGuest: 4, elementType: 'TABLE', layoutVersion: 3, guests: [] },
  { id: 't-2', title: 'Маса 2', maxGuest: 2, elementType: 'TABLE', layoutVersion: 1, guests: [] },
  { id: 'e-1', title: 'Бина', elementType: 'STAGE', layoutVersion: 0, guests: [] },
]

const UNSEATED = [
  { id: 'g-1', name: 'Ана', numOfGuests: 1 },
  { id: 'g-2', name: 'Марко', numOfGuests: 3 },
  { id: 'g-3', name: 'Лила', numOfGuests: 1, householdKey: 'petrovski', householdName: 'Петровски' },
  { id: 'g-4', name: 'Оливер', numOfGuests: 1, householdKey: 'petrovski', householdName: 'Петровски' },
]

/** The server's refusal of a full table, with its numbers. */
const full = (free, needed) => ({
  errorCode: 'BR_SEATING_TABLE_FULL', detail: `Масата „Маса 2“ има ${free} слободни места, а потребни се ${needed}.`,
  validationErrors: { free: String(free), needed: String(needed), table: 'Маса 2' },
})

/** What the page actually sent. */
let reserveCalls = []
let seatCalls = []

/** @param overrides lets one test change the lock or a response */
async function stubApi(page, overrides = {}) {
  reserveCalls = []
  seatCalls = []

  await page.route('**/v1/api/**', async (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname.replace('/v1/api', '')
    const method = route.request().method()

    const wrapped = (data) => route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ success: true, message: null, data }),
    })
    const bare = (data) => route.fulfill({
      status: 200, contentType: 'application/json', body: JSON.stringify(data),
    })

    if (path.endsWith('/seating/tables')) return wrapped(overrides.tables ?? TABLES)
    if (path.endsWith('/seating/unseated')) return wrapped(overrides.unseated ?? UNSEATED)

    if (path.endsWith('/seating/lock')) {
      if (method === 'DELETE') return wrapped(null)
      return wrapped(overrides.lock ?? { granted: true, readOnly: false, lock: null })
    }

    if (path.endsWith('/reserved')) {
      reserveCalls.push([path.split('/').at(-2), JSON.parse(route.request().postData() || '{}')])
      return wrapped(TABLES[0])
    }

    if (path.endsWith('/seating/seat-group')) {
      const call = JSON.parse(route.request().postData() || '{}')
      seatCalls.push(call)
      const refusal = overrides.refuse?.(call)
      if (refusal) {
        // The real shape: ApiResponse wrapping an ApiError. A flat {detail}
        // would be normalized to "HTTP 400" and the test would prove nothing.
        return route.fulfill({
          status: 422, contentType: 'application/json',
          body: JSON.stringify({ success: false, message: 'Refused', data: { status: 422, type: 'BUSINESS', ...refusal } }),
        })
      }
      return wrapped(TABLES[0])
    }

    // The dashboard shell asks for a few other things on the way in.
    const byId = path.match(/^\/events\/([0-9a-f-]+)$/i)
    if (byId) return bare({ id: EVENT, name: 'Свадба', categoryType: 'WEDDING', status: 'ACTIVATED' })
    if (path === '/events/workspace') return wrapped([])
    return bare([])
  })
}

async function openPlanView(page) {
  await page.goto('/mk/dashboard/events/tables')
  await page.getByRole('tab', { name: 'План на сала' }).click()
}

test.beforeEach(async ({ page }) => {
  await signIn(page, { userId: USER, eventId: EVENT })
})

test('the unassigned guests are visible, so the plan cannot look finished', async ({ page }) => {
  await stubApi(page)
  await openPlanView(page)

  await expect(page.getByRole('region', { name: 'Нераспоредени' })).toBeVisible()
  await expect(page.locator('[data-guest-id="g-1"]')).toContainText('Ана')
  await expect(page.locator('[data-guest-id="g-2"]')).toContainText('Марко')
  // The party size travels with the guest — three chairs, not one.
  await expect(page.locator('[data-guest-id="g-2"]')).toContainText('3')
})

test('a guest can be seated with the keyboard alone', async ({ page }) => {
  await stubApi(page)
  await openPlanView(page)

  // Select by keyboard, exactly as dragging would select.
  await page.locator('[data-guest-id="g-1"]').focus()
  await page.keyboard.press('Enter')

  await expect(page.getByText('Избрани: 1')).toBeVisible()

  await page.selectOption('#move-target', 't-1')
  await page.getByRole('button', { name: 'Премести' }).click()

  await expect(page.locator('#move-target')).toHaveCount(0)
})

test('a full table asks rather than assuming', async ({ page }) => {
  await stubApi(page, {
    refuse: (call) => (call.allowOverflow ? null : full(0, 3)),
  })
  await openPlanView(page)

  await page.locator('[data-guest-id="g-2"]').click()
  await page.selectOption('#move-target', 't-2')
  await page.getByRole('button', { name: 'Премести' }).click()

  const dialog = page.locator('.ivy-modal')
  await expect(dialog).toContainText('Слободни места: 0. Потребни се: 3.')
  await dialog.getByRole('button', { name: 'Сепак смести' }).click()
  await expect.poll(() => seatCalls.length).toBe(2)
  expect(seatCalls[1]).toMatchObject({ guestIds: ['g-2'], tableId: 't-2', allowOverflow: true })
})

test('somebody else holding the lock leaves the plan readable', async ({ page }) => {
  await stubApi(page, {
    lock: {
      granted: false, readOnly: true,
      lock: { holderName: 'Марко', expiresAt: new Date(Date.now() + 90_000).toISOString() },
    },
  })
  await openPlanView(page)

  await expect(page.getByRole('status')).toContainText('Марко')
  await expect(page.getByRole('status')).toContainText('го уредува распоредот')

  // Read-only, not blank: the plan is still worth looking at.
  await expect(page.getByRole('heading', { name: 'Маса 1' })).toBeVisible()
  await expect(page.locator('[data-guest-id="g-1"]')).toBeVisible()
  // And not editable — no move bar to reach for.
  await expect(page.locator('#move-target')).toHaveCount(0)
})

test('fixed elements are shown apart from the tables — a stage is not somewhere to sit', async ({ page }) => {
  await stubApi(page)
  await openPlanView(page)

  await expect(page.getByText('Фиксни елементи')).toBeVisible()
  await expect(page.getByText('Бина')).toBeVisible()
  // And not offered as a destination.
  await page.locator('[data-guest-id="g-1"]').click()
  await expect(page.locator('#move-target option')).toHaveCount(3) // placeholder + two tables
})

test('a household moves as one call, not two', async ({ page }) => {
  await stubApi(page)
  await openPlanView(page)

  // One click on the household badge picks the whole family.
  await page.locator('[data-guest-id="g-3"] [data-household-key="petrovski"]').click()
  await expect(page.getByText('Избрани: 2')).toBeVisible()
  await expect(page.getByText('како домаќинство')).toBeVisible()

  await page.selectOption('#move-target', 't-1')
  await page.getByRole('button', { name: 'Премести' }).click()
  await expect(page.locator('#move-target')).toHaveCount(0)

  // The point: one atomic call the backend can refuse whole, not per-guest
  // seating that leaves the last member wherever the table ran out.
  expect(seatCalls).toEqual([{ guestIds: ['g-3', 'g-4'], tableId: 't-1', expectedVersion: 3, allowOverflow: false }])
})

test('a household member can still be moved alone', async ({ page }) => {
  await stubApi(page)
  await openPlanView(page)

  // Selecting one member of a family is not selecting the family.
  await page.locator('[data-guest-id="g-3"]').click()
  await expect(page.getByText('Избрани: 1')).toBeVisible()
  await expect(page.getByText('како домаќинство')).toHaveCount(0)

  await page.selectOption('#move-target', 't-1')
  await page.getByRole('button', { name: 'Премести' }).click()

  await expect.poll(() => seatCalls.map((call) => call.guestIds)).toEqual([['g-3']])
})

test('a plan edited underneath is refused, not silently overwritten', async ({ page }) => {
  await stubApi(page, {
    refuse: () => ({ errorCode: 'BR_VALIDATION_FAILED', detail: 'Распоредот беше сменет од друг корисник. Освежи и обиди се повторно.' }),
  })
  await openPlanView(page)

  await page.locator('[data-guest-id="g-1"]').click()
  await page.selectOption('#move-target', 't-1')
  await page.getByRole('button', { name: 'Премести' }).click()

  // A conflict is not an overflow — it gets the banner, not the "seat anyway"
  // question. Offering to force a stale write is how the other person's work
  // disappears.
  await expect(page.getByRole('alert')).toContainText('сменет од друг корисник')
  await expect(page.locator('.ivy-modal')).toHaveCount(0)

  // The version the editor sent is the one it was showing — that is what lets
  // the backend notice the race at all.
  expect(seatCalls[0].expectedVersion).toBe(3)
})

test('search narrows the list and says what it is hiding', async ({ page }) => {
  await stubApi(page)
  await openPlanView(page)

  await page.getByPlaceholder('Барај гостин…').fill('Ана')

  await expect(page.locator('[data-guest-id="g-1"]')).toBeVisible()
  await expect(page.locator('[data-guest-id="g-2"]')).toHaveCount(0)
  // The count of what is hidden is the point — a filtered list must not read
  // as a finished one.
  await expect(page.getByText('3 скриени од пребарувањето')).toBeVisible()
})

const FAMILY = ['Ана', 'Бојан', 'Вера', 'Горан'].map((name, i) => ({
  id: `f-${i}`, name, numOfGuests: 1, householdKey: 'stojanovi', householdName: 'Стојанови',
}))

for (const width of [390, 1280]) {
  test(`four of a family are asked about before three free seats, and can be split on purpose, ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 860 })
    await stubApi(page, {
      unseated: [],
      tables: [
        { id: 't-1', title: 'Маса 1', maxGuest: 8, elementType: 'TABLE', layoutVersion: 3, guests: FAMILY },
        { id: 't-2', title: 'Маса 2', maxGuest: 4, reservedSeats: 1, elementType: 'TABLE', layoutVersion: 1, guests: [] },
      ],
      refuse: (call) => (call.guestIds.length > 3 && !call.allowOverflow ? full(3, 4) : null),
    })
    await openPlanView(page)
    // Already seated, and moved as a group with the keyboard alone.
    await page.locator('[data-guest-id="f-0"] [data-household-key]').focus()
    await page.keyboard.press('Enter')
    await expect(page.getByText('Избрани: 4')).toBeVisible()
    await page.selectOption('#move-target', 't-2')
    await page.getByRole('button', { name: 'Премести' }).press('Enter')

    const dialog = page.locator('.ivy-modal')
    await expect(dialog).toContainText('Слободни места: 3. Потребни се: 4.')
    await dialog.getByLabel('Ана').check()
    await dialog.getByLabel('Бојан').check()
    await dialog.getByLabel('Вера').check()
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/seating-split-${width}.png` })
    await dialog.getByLabel('Горан').check()
    await expect(dialog.getByTestId('seat-some')).toBeDisabled()
    await dialog.getByLabel('Горан').uncheck()
    await dialog.getByTestId('seat-some').click()
    await expect.poll(() => seatCalls.length).toBe(2)
    expect(seatCalls[1]).toMatchObject({ guestIds: ['f-0', 'f-1', 'f-2'], tableId: 't-2', allowOverflow: false })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    await expect(dialog).toBeHidden()
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/seating-${width}.png`, fullPage: true })
  })
}

test('seats can be kept free, and a family in two places is marked', async ({ page }) => {
  await stubApi(page, {
    unseated: [FAMILY[0]],
    tables: [{ id: 't-1', title: 'Маса 1', maxGuest: 4, reservedSeats: 1, elementType: 'TABLE', layoutVersion: 3, guests: [FAMILY[1], FAMILY[2]] }],
  })
  await openPlanView(page)
  await expect(page.getByTestId('seating-waiting')).toHaveText('1 лица без место · 1 слободни места')
  await expect(page.locator('[data-guest-id="f-0"]')).toContainText('на повеќе места')
  await page.getByRole('button', { name: 'Едно резервирано место повеќе на Маса 1' }).click()
  await expect.poll(() => reserveCalls).toEqual([['t-1', { seats: 2, expectedVersion: 3 }]])
})
