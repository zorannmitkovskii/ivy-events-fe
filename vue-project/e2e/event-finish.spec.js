/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** After the event: what is open, the end of the work and what the client is given (AG-108). */
const USER = '11111111-1111-1111-1111-111111111111'
const EVENT = '22222222-2222-2222-2222-222222222222'
const ORG = '33333333-3333-3333-3333-333333333333'

for (const width of [360, 1280]) {
  test(`the agency sees what is open, finishes and gives only what it ticks (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
    const state = { over: true, finishedAt: null, mayFinish: true, tasks: [{ id: 't1', title: 'Врати вазни', date: '2026-12-20' }],
      services: [{ vendor: 'Сала Езеро', service: 'Простор', status: 'HELD', date: null }], contributions: 3, unrated: 0, gallery: { closed: null, uploadUntil: null, accessUntil: '2027-12-20' } }
    const desk = { people: [{ spaceId: 's1', name: 'Мира', waiting: false }], papers: [{ versionId: 'v1', title: 'План', version: 2, fileName: 'plan.pdf', given: [] }, { versionId: 'v2', title: 'Интерно', version: 1, fileName: 'x.pdf', given: [] }],
      gallery: true, galleryGiven: [], mayGive: true }
    let given
    let retried = 0
    await page.route('**/v1/api/**', (route) => {
      const request = route.request()
      const path = new URL(request.url()).pathname.replace('/v1/api', '')
      const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
      const ok = (data) => json({ success: true, data })
      if (path === '/me/privileges') return ok([{ type: 'AGENCY', owner: true, privileges: [] }])
      if (path.endsWith('/finish')) { if (request.method() === 'POST') state.finishedAt = '2026-12-31T10:00:00Z'; return ok(state) }
      if (path.endsWith('/handover')) { if (request.method() === 'POST') { given = request.postDataJSON(); desk.papers[0].given = ['s1'] } return ok(desk) }
      if (path.endsWith('/post-event/retry')) { retried++; return ok(1) }
      if (path.endsWith('/post-event/preview')) return ok({ actions: ['THANK_YOU'], audience: 'CONFIRMED', recipients: 5, recipientsWithEmail: 4, dueAt: null, alreadyRan: true, cancelled: false, failed: retried ? 0 : 1 })
      if (path.endsWith('/post-event')) return ok({ delayDays: 3, enabledActions: ['THANK_YOU'], audience: 'CONFIRMED', galleryDownloadsAllowed: true, ranAt: '2026-12-25T10:00:00Z', recipientsNotified: 3 })
      if (path === `/events/${EVENT}`) return json({ id: EVENT, name: 'Свадба на Мира', status: 'ACTIVE', orgId: ORG, lang: 'mk', categoryType: 'WEDDING', date: '2026-12-22' })
      if (path === '/events/workspace' || path.endsWith('/event-tables')) return json([])
      return ok(null)
    })
    await signIn(page, { userId: USER, eventId: EVENT, roles: ['AGENCY'] })
    await page.goto('/mk/dashboard/events/post-event')

    const card = page.getByTestId('event-finish')
    await expect(card).toContainText('Врати вазни')
    await expect(card).toContainText('Сала Езеро · Простор (резервирана)')
    await expect(card.getByRole('link', { name: /одобрување: 3/ })).toBeVisible()
    const hand = page.getByTestId('handover')
    await expect(hand.getByTestId('handover-give')).toBeDisabled()
    await hand.getByLabel(/План/).check()
    await hand.getByLabel('Мира').check()
    await page.waitForTimeout(300)
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/finish-${width}.png`, fullPage: true })
    await hand.getByTestId('handover-give').click()
    await expect(page.getByText('Мира ќе добие пристап до: План.')).toBeVisible()
    expect(given).toBeUndefined()
    await page.getByRole('dialog').getByRole('button', { name: 'Предај', exact: true }).click()
    await expect(hand.getByRole('status')).toBeVisible()
    expect(given).toEqual({ people: ['s1'], versions: ['v1'], gallery: false })

    await card.getByTestId('finish').click()
    await page.getByRole('dialog').getByRole('button', { name: 'Заврши настан' }).click()
    await expect(card).toContainText('Настанот е завршен')
    await expect(card).toContainText('Врати вазни')

    await page.getByTestId('post-retry').click()
    await expect(page.getByTestId('post-retry')).toHaveCount(0)
    expect(retried).toBe(1)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })
}
