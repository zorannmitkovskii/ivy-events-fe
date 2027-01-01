/* global process */
import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { exampleResult } from '../src/utils/seatingExample.js'
import { signIn } from './support/session.js'

/**
 * R30-17: the guide's six test guests on the panel's own seating screen. What
 * the guide says before and after the move is what the screen shows.
 *
 * GUIDE_PICTURES=<folder> also takes the two pictures of the guide.
 */

const EVENT = 'aaaaaaaa-0000-0000-0000-000000000001'
const texts = (lang) => JSON.parse(readFileSync(new URL(`../src/i18n/locales/${lang}.json`, import.meta.url), 'utf8'))

async function stub(page, rows) {
  const guests = rows.map(([name, table], i) => ({ id: `g-${i + 1}`, name, numOfGuests: 1, table }))
  const titles = [...new Set(rows.map(([, table]) => table).filter(Boolean))]
  const plain = ({ id, name, numOfGuests }) => ({ id, name, numOfGuests })
  await page.route('**/v1/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace('/v1/api', '')
    const wrapped = (data) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ success: true, data }) })
    const tables = () => titles.map((title, i) => ({ id: `t-${i + 1}`, title, maxGuest: 4, elementType: 'TABLE', layoutVersion: 1, guests: guests.filter((g) => g.table === title).map(plain) }))
    if (path.endsWith('/seating/tables')) return wrapped(tables())
    if (path.endsWith('/seating/unseated')) return wrapped(guests.filter((g) => !g.table).map(plain))
    if (path.endsWith('/seating/lock')) return wrapped({ granted: true, readOnly: false, lock: null })
    if (/\/seating\/seat(-group)?$/.test(path)) {
      const sent = JSON.stringify(route.request().postDataJSON())
      const to = tables().find(({ id }) => sent.includes(`"${id}"`))
      guests.filter(({ id }) => sent.includes(`"${id}"`)).forEach((g) => { g.table = to.title })
      return wrapped(tables().find(({ id }) => id === to.id))
    }
    if (/^\/events\/[0-9a-f-]+$/i.test(path)) return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ id: EVENT, name: 'Test', categoryType: 'WEDDING', status: 'ACTIVATED' }) })
    return route.fulfill({ contentType: 'application/json', body: '[]' })
  })
}

if (process.env.GUIDE_PICTURES) test.use({ deviceScaleFactor: 2 })

for (const lang of ['mk', 'en', 'sq']) {
  test(`${lang}: one guest without a table, then nobody`, async ({ page }) => {
    const t = texts(lang)
    const { rows } = t.seatingGuide.example
    await page.setViewportSize({ width: 700, height: 900 })
    const unseated = t.seating.unseated
    const [before, after] = ['before', 'after'].map((key) => Object.fromEntries(exampleResult(rows, unseated).map((row) => [row.place, row[key]])))
    const screen = page.locator('.seating-editor')
    /** What the panel shows, against the numbers of the guide's table. */
    async function shows(numbers, moment) {
      const said = (await screen.innerText()).replace(/\s+/g, ' ')
      for (const [place, count] of Object.entries(numbers)) expect(said).toContain(place === unseated ? `${place} ${count}` : `${place} ${count}/4`)
      if (process.env.GUIDE_PICTURES) await screen.screenshot({ path: `${process.env.GUIDE_PICTURES}/${lang}-${moment}.png` })
    }
    await signIn(page, { userId: '11111111-1111-1111-1111-111111111111', eventId: EVENT })
    await stub(page, rows)
    await page.goto(`/${lang}/dashboard/events/tables`)
    await page.getByRole('tab', { name: t.tables.planView }).click()
    await expect(page.locator('[data-guest-id]')).toHaveCount(6)
    await shows(before, 'before')

    // Step 3 of the guide, as it is written there.
    const left = page.locator('[data-guest-id]').filter({ hasText: rows.find(([, table]) => !table)[0] })
    await left.click()
    await page.selectOption('#move-target', 't-2')
    await page.locator('.seating-editor').getByRole('button', { name: t.seating.move, exact: true }).click()
    await expect(page.locator('#move-target')).toHaveCount(0)
    await expect(screen).toContainText(t.seating.allSeated)
    await shows(after, 'after')
  })
}

for (const width of [360, 1280]) {
  test(`${width} px: from "About" to the example and its two pictures`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
    await page.setViewportSize({ width, height: 800 })
    await page.route('**/v1/api/**', (route) => route.fulfill({ contentType: 'application/json', body: '[]' }))
    await page.goto('/mk/about')
    await page.getByTestId('about-example').click()
    await expect(page).toHaveURL(/\/mk\/raspored-po-masi#guide-example$/)
    await expect(page.locator('#guide-example')).toBeInViewport()
    await expect(page.getByTestId('guide-result').getByRole('row')).toHaveText([/Пред.*Потоа/, /Маса 1.*3.*3/, /Маса 2.*2.*3/, /Нераспоредени.*1.*0/, /Вкупно гости.*6.*6/])
    for (const picture of await page.locator('.pictures img').all()) {
      await picture.scrollIntoViewIfNeeded()
      await expect.poll(() => picture.evaluate((image) => image.naturalWidth)).toBe(1336)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
  })
}
