import { test, expect } from '@playwright/test'
import { stubPackages } from './support/packages.js'

/** AEO-01: the twenty questions asked most, each on an address of its own. What the answer has to say, in Macedonian. */
const ANSWERS = {
  'invitation-price': '790 ден. за роденден', payment: 'Плаќате еднаш', 'edit-after-sending': 'Да, поканата можете', photos: 'QR-кодот', rsvp: 'Гостите потврдуваат',
  'plus-one': 'се бројат како две лица', 'share-invitation': 'линк и QR-код', 'event-types': 'роденден, матура, дипломирање', 'gallery-access': 'секој што го има линкот',
  'seating-plan': 'од пакетот Прослава за 1.490', 'gallery-included': 'Спомени за 3.490', 'upload-period': 'до 30 дена', 'package-upgrade': 'уште 2.000',
  'table-finder': 'Pro за 4.999', 'qr-check-in': 'личниот QR-код', 'guest-import': 'до 5.000 гости', 'meals-and-allergies': 'избираат јадење',
  'dj-export': 'Извези список за DJ', spotify: 'Premium за 8.999', 'live-photos': 'екран во салата',
}

test('each of twenty answers opens from its own link, and stays open in another language', async ({ page }) => {
  test.setTimeout(120_000)
  await stubPackages(page)
  expect(Object.keys(ANSWERS)).toHaveLength(20)
  for (const [id, says] of Object.entries(ANSWERS)) {
    // Another page between two answers: each link is opened anew, not scrolled to.
    await page.goto('about:blank')
    await page.goto(`/mk/faq#${id}`)
    const item = page.locator(`[id="${id}"]`)
    await expect(item.locator('.faq-question'), id).toHaveAttribute('aria-expanded', 'true')
    await expect(item, id).toContainText(says)
    await expect(item.locator('.faq-question'), id).toBeInViewport()
  }
  await page.goto('/sq/faq#qr-check-in')
  await expect(page.locator('#qr-check-in .faq-question')).toHaveAttribute('aria-expanded', 'true')
  await expect(page.locator('#qr-check-in')).toContainText('4.999')
})

test('the guide is reached from the weddings and the questions, and leads on', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 })
  await stubPackages(page)
  await page.route('**/public/invitation-templates', (route) => route.fulfill({ json: [{ id: 't-1', name: 'Garden Gate', path: 'invitations/garden-gate', eventCategory: 'WEDDING', active: true }] }))
  await page.goto('/mk/designs/wedding')
  await page.getByTestId('to-guide').click()
  await expect(page).toHaveURL(/\/mk\/raspored-po-masi$/)
  await expect(page.locator('h1')).toHaveText('Гости од Excel, распоред по маси и QR на влез')
  await expect(page.getByTestId('guide-needs')).toContainText('Pro од 4.999')
  await expect(page.getByTestId('guide-needs')).toContainText('„Прослава“ за 1.490')
  await expect(page.getByTestId('guide-step')).toHaveCount(5)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
  await page.screenshot({ path: 'test-results/guide-360.png', fullPage: true })
  await page.goto('/en/faq#table-finder')
  await page.locator('#table-finder').getByRole('link', { name: /Guide/ }).click()
  await expect(page).toHaveURL(/\/en\/raspored-po-masi$/)
  await page.getByRole('link', { name: 'See what Pro has' }).click()
  await expect(page.locator('#compare')).toBeInViewport()
})
