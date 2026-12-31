/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** A talk with a client is written down and the agreed contact takes the request off the late list (AG-69). */
const USER = '11111111-1111-1111-1111-111111111111'

for (const width of [360, 1280]) {
  test(`a late request gets a new agreed contact and leaves the list (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    const lead = { id: 'lead-1', name: 'Свадба Ристески', stage: 'INQUIRY', nextAction: 'Јави се за термин', nextActionAt: '2020-01-01' }
    const talks = []
    let sent = null
    await page.route('**/v1/api/**', async (route) => {
      const request = route.request()
      const path = new URL(request.url()).pathname.replace('/v1/api', '')
      const wrapped = (data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data }) })
      if (path === '/crm/leads') return wrapped([lead])
      if (path === '/crm/leads/lead-1/talks') {
        if (request.method() === 'POST') {
          sent = request.postDataJSON()
          talks.unshift({ id: 't-1', author: 'Ана', ...sent })
          Object.assign(lead, { nextAction: sent.nextAction, nextActionAt: sent.nextAt })
        }
        return wrapped(talks)
      }
      if (path === '/me/privileges') return wrapped([{ type: 'AGENCY', owner: true, privileges: ['agency:dashboard', 'agency:crm', 'agency:crm-edit'] }])
      return wrapped(null)
    })
    await page.addInitScript(() => {
      localStorage.setItem('cookie_consent', 'declined')
      localStorage.setItem('cookie_consent_version', '2')
    })
    await signIn(page, { userId: USER, eventId: 'none', lang: 'mk', roles: ['AGENCY', 'USER'] })
    await page.goto('/mk/agency/pipeline')

    await expect(page.locator('.lines .pill.red')).toHaveCount(1)
    await page.getByTestId('talks-lead-1').click()
    await expect(page.getByTestId('talk-step')).toContainText('Јави се за термин')

    await page.getByTestId('talk-body').fill('Се договоривме за средба')
    await page.getByTestId('talk-next').fill('Средба во сала')
    await page.getByTestId('talk-save').click()
    await expect(page.getByRole('alert')).toContainText('и опис и датум')
    await page.getByTestId('talk-next-at').fill('2099-03-01')
    await page.getByTestId('talk-save').click()

    await expect(page.getByTestId('talk')).toContainText('Се договоривме за средба')
    await expect(page.getByTestId('talk-step')).toContainText('Средба во сала')
    expect(sent).toMatchObject({ kind: 'CALL', nextAction: 'Средба во сала', nextAt: '2099-03-01', stepDone: false })
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/talks-${width}.png` })
    await page.keyboard.press('Escape')
    await expect(page.locator('.lines .pill.red')).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })
}
