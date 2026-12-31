import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** Marketing mail: pick, review, cancel or send (AD-02). */

const people = Array.from({ length: 12 }, (_, i) => ({ email: `guest${String(i).padStart(2, '0')}@ivy.test`, consent: 'CONFIRMED', source: 'newsletter', discountCode: null }))
const others = [
  { email: 'odjaven@ivy.test', consent: 'UNSUBSCRIBED', source: 'contact', discountCode: null },
  { email: 'popust@ivy.test', consent: 'UNKNOWN', source: 'legacy_discount_signup', discountCode: 'IVY10' },
]

for (const [name, viewport] of [['phone', { width: 390, height: 844 }], ['desktop', { width: 1366, height: 860 }]]) {
  test(`${name}: every page can be picked, cancelling sends nothing, confirming sends once`, async ({ page }, info) => {
    const sent = []
    await page.route('**/v1/api/**', (route) => {
      const path = new URL(route.request().url()).pathname.replace('/v1/api', '')
      const respond = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
      if (path === '/admin/email-templates/recipients') return respond([...others, ...people])
      if (path === '/admin/email-templates') return respond([{ id: 't-1', name: 'Пролетна понуда', subject: 'Тема од шаблонот' }])
      if (path === '/admin/email-templates/send/preview') {
        const { emails, subject } = route.request().postDataJSON()
        return respond({ templateName: 'Пролетна понуда', subject: subject || 'Тема од шаблонот', html: '<h2>Здраво Ана</h2><p>Нови покани.</p>', requested: emails.length, recipients: emails, unsubscribed: 0, unconfirmed: 0, duplicates: 0 })
      }
      if (path === '/admin/email-templates/send') {
        sent.push(route.request().postDataJSON())
        return respond({ totalRequested: 12, queued: 12, alreadyQueued: 0, excluded: 0 })
      }
      return respond([])
    })
    await page.setViewportSize(viewport)
    await signIn(page, { userId: '11111111-1111-1111-1111-111111111111', eventId: 'none', lang: 'mk', roles: ['ADMIN'] })
    await page.goto('/mk/admin/email-send')

    await expect(page.getByLabel('Избери odjaven@ivy.test')).toBeDisabled()
    await expect(page.getByLabel('Избери popust@ivy.test')).toBeDisabled()
    await page.getByTestId('select-page').check()
    await expect(page.getByTestId('scope')).toContainText('Избрани 8 од 12')
    await page.getByTestId('select-all').click()
    await expect(page.getByTestId('scope')).toContainText('Избрани 12 од 12')
    await page.locator('#send-template').selectOption('t-1')
    await page.screenshot({ path: info.outputPath(`list-${name}.png`), fullPage: true })

    await page.getByTestId('review').click()
    await expect(page.getByTestId('final-count')).toHaveText('12')
    await expect(page.frameLocator('.review-frame').getByText('Здраво Ана')).toBeVisible()
    await page.screenshot({ animations: 'disabled', path: info.outputPath(`review-${name}.png`) })
    await page.getByTestId('cancel-send').click()
    await expect(page.getByRole('dialog', { name: 'Што ќе се испрати' })).toHaveCount(0)
    expect(sent).toHaveLength(0)

    await page.getByTestId('review').click()
    await page.getByTestId('confirm-send').dblclick()
    await expect(page.getByTestId('done')).toContainText('12')
    expect(sent).toHaveLength(1)
    expect(sent[0].requestId).toBeTruthy()

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow).toBeLessThanOrEqual(0)
  })
}
