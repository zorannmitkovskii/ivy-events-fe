/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** The agency writes its own words, and a message with a hole in it is not sent (AG-116). */
const USER = '11111111-1111-1111-1111-111111111111'
const LEAD = { id: 'l-1', name: 'Свадба на Мира', stage: 'PROPOSAL', contactEmail: 'mira@client.test', contactPhone: null }
const SHEET = {
  kind: 'INQUIRY', lang: 'mk', variables: ['client', 'event', 'agency'], own: false, changed: false, publishedAt: null,
  text: { subject: 'Го добивме вашето барање: {event}', body: 'Здраво {client},\n\nви благодариме за барањето.\n\nПоздрав,\n{agency}' },
}

for (const width of [360, 1280]) {
  test(`templates and a message to a client (${width})`, async ({ page }) => {
    let sent = null
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
    await page.route('**/v1/api/**', (route) => {
      const request = route.request()
      const path = new URL(request.url()).pathname.replace('/v1/api', '')
      if (path === '/crm/leads/l-1/messages') { sent = request.postDataJSON(); return route.fulfill({ status: 204 }) }
      const data = path === '/me/privileges' ? [{ type: 'AGENCY', owner: true, privileges: ['agency:dashboard', 'agency:crm', 'agency:crm-edit', 'agency:finance'] }]
        : path === '/crm/message-templates' ? { language: 'mk', sheets: [SHEET], examples: { mk: { client: 'Марија Примерова', event: 'Свадба на Марија и Петар', agency: 'Агенција Пример' } } }
          : path === '/crm/leads' || path === '/crm/leads/open' ? [LEAD]
            : path === '/crm/leads/l-1/messages/preview' ? { to: LEAD.contactEmail, lang: 'mk', subject: 'Понуда за Свадба на Мира', body: 'Вкупниот износ е {total}.', missing: ['total'] } : null
      return route.fulfill({ json: { success: true, data } })
    })
    await signIn(page, { userId: USER, eventId: 'none', lang: 'mk', roles: ['AGENCY'] })
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

    await page.goto('/mk/agency/settings?tab=messages')
    await expect(page.getByTestId('example-subject')).toHaveText('Го добивме вашето барање: Свадба на Марија и Петар')
    expect(await fits()).toBeLessThanOrEqual(0)
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/templates-${width}.png`, fullPage: true })

    await page.goto('/mk/agency/pipeline')
    await page.getByTestId('message-l-1').click()
    await expect(page.getByTestId('message-missing')).toContainText('Вкупен износ')
    await expect(page.getByTestId('message-send')).toBeDisabled()
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/message-${width}.png` })
    await page.getByTestId('message-body').fill('Вкупниот износ е 90.000 ден.')
    await page.getByTestId('message-send').click()
    await expect(page.getByTestId('message-sent')).toBeVisible()
    expect(sent.body).toBe('Вкупниот износ е 90.000 ден.')
  })
}
