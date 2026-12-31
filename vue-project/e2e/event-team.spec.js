/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** Who works on an event, and handing the work over (AG-53). */

const USER_ID = '11111111-1111-1111-1111-111111111111'
const EVENT_ID = '8924484d-ff82-43f2-b8e2-405813312db9'
const task = { id: 't1', title: 'Договор со цвеќарницата', date: '2027-05-04T10:00:00', status: 'PENDING' }
const ivana = { id: 'i', name: 'Ивана Илиева', lead: true, work: null, openTasks: [] }
const marija = { id: 'm', name: 'Марија Стоевска', lead: false, work: 'GUEST_MANAGER', openTasks: [task] }

async function open(page, sent) {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.route('**/v1/api/**', (route) => {
    const url = new URL(route.request().url())
    const json = (data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) })
    if (url.pathname.includes('/agency-team')) {
      if (route.request().method() === 'DELETE') {
        sent.push(`${url.pathname.split('/').pop()}${url.search}`)
        return json({ success: true, data: { members: [{ ...ivana, openTasks: [task] }], others: [] } })
      }
      return json({ success: true, data: { members: [ivana, marija], others: [{ id: 's', name: 'Стефан' }] } })
    }
    if (url.pathname.endsWith(`/events/${EVENT_ID}`)) return json({ id: EVENT_ID, name: 'Ана и Марко', categoryType: 'WEDDING', status: 'ACTIVE', date: '2027-06-12' })
    if (/\/(events|guests|event-tables|workspace)$/.test(url.pathname) && !url.pathname.includes('primary')) return json([])
    return json({ success: true, message: null, data: null })
  })
  await signIn(page, { userId: USER_ID, eventId: EVENT_ID, roles: ['USER', 'AGENCY'] })
  await page.goto('/mk/dashboard/events/settings')
}

test('a colleague leaves the event only after somebody takes over the open tasks', async ({ page }) => {
  const sent = []
  await open(page, sent)
  const card = page.getByTestId('lead-organizer')
  await expect(card.getByTestId('event-helper')).toContainText('Марија Стоевска')
  if (process.env.SHOTS) await card.screenshot({ path: `${process.env.SHOTS}/event-team.png` })

  await card.getByTestId('event-helper').getByRole('button', { name: 'Отстрани' }).click()
  const dialog = page.locator('.ivy-modal')
  await expect(dialog).toContainText('Договор со цвеќарницата')
  await expect(dialog.getByTestId('remove-confirm')).toBeDisabled()
  await dialog.getByTestId('takes-over').selectOption({ label: 'Ивана Илиева' })
  if (process.env.SHOTS) {
    await page.waitForTimeout(600)
    await page.screenshot({ path: `${process.env.SHOTS}/event-team-leave.png` })
  }
  await dialog.getByTestId('remove-confirm').click()

  await expect(card.getByTestId('event-helper')).toHaveCount(0)
  expect(sent).toEqual(['m?transferTo=i'])
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
})
