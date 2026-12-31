/* global process, Buffer */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** Clients from a file: first shown, those known are asked about, and the export has who is on the screen (AG-73). */
const people = [{ name: 'Мира Илиева', role: 'Маркетинг', email: 'mira@alfa.mk', phone: '070111222' }, { name: 'Сашо Петров', role: 'Финансии', email: '', phone: '' }]
const row = (n, name, status, more = {}) => ({ row: n, name, kind: 'COMPANY', contacts: people, status, issues: [], knownId: null, knownName: null, by: [], missing: 0, ...more })
const listed = (id, name) => ({ id, kind: 'COMPANY', name, contacts: [], requests: 0, events: 0, lastAt: '2026-10-01T10:00:00Z', mayBeTwo: false })

for (const width of [360, 1280]) {
  test(`clients are imported after a look, and exported as filtered (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    const sent = {}
    await page.route('**/v1/api/**', async (route) => {
      const request = route.request()
      const path = new URL(request.url()).pathname.replace('/v1/api', '')
      const wrapped = (data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data }) })
      if (path === '/crm/client-files/preview') {
        const named = (request.postData() || '').includes('1:CONTACT')
        return wrapped({
          hasName: true,
          columns: [{ index: 0, header: 'Фирма', field: 'CLIENT', sample: 'Алфа ДОО' }, { index: 1, header: 'Човек', field: named ? 'CONTACT' : null, sample: 'Мира Илиева' }],
          rows: [
            row(2, 'Нова ДОО', 'NEW'),
            row(4, 'Алфа ДОО', 'EXISTS', { knownId: 'a', knownName: 'Алфа ДОО', by: ['EMAIL', 'NAME'], missing: 1 }),
            row(6, 'Бета', 'ERROR', { contacts: [], issues: [{ row: 6, code: 'EMAIL_INVALID' }] }),
          ],
        })
      }
      if (path === '/crm/client-files/confirm') {
        sent.confirm = request.postData()
        return wrapped({ created: 1, people: 1, skipped: 0, rejected: 1 })
      }
      if (path === '/crm/client-files/export') {
        sent.export = request.postDataJSON()
        return route.fulfill({ status: 200, contentType: 'application/octet-stream', body: 'x' })
      }
      if (path === '/crm/clients') return wrapped([listed('a', 'Алфа ДОО'), listed('g', 'Гама')])
      if (path === '/crm/leads') return wrapped([])
      return wrapped(null)
    })
    await page.addInitScript(() => {
      localStorage.setItem('cookie_consent', 'declined')
      localStorage.setItem('cookie_consent_version', '2')
    })
    await signIn(page, { userId: '11111111-1111-1111-1111-111111111111', eventId: 'none', lang: 'mk', roles: ['AGENCY', 'USER'] })
    await page.goto('/mk/agency/pipeline?view=clients')

    await page.getByTestId('clients-import').click()
    await page.getByTestId('clients-file').setInputFiles({ name: 'klienti.csv', mimeType: 'text/csv', buffer: Buffer.from('x') })
    await page.getByTestId('import-column-1').selectOption('CONTACT')
    await expect(page.getByTestId('clients-summary')).toContainText('Нови: 1')
    await expect(page.getByTestId('client-row').first()).toContainText('Ред 6: неважечка е-пошта')
    await expect(page.getByTestId('clients-confirm')).toHaveText(/Увези 1 клиент$/)
    await page.getByTestId('client-choice-4').selectOption('LINK')
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/client-files-${width}.png` })
    await page.getByTestId('clients-confirm').click()
    await expect(page.getByTestId('clients-imported')).toContainText('Додадени клиенти: 1')
    expect(sent.confirm).toContain('1:CONTACT')
    expect(sent.confirm).toContain('4:LINK')
    await page.locator('.ivy-modal__footer').getByRole('button').click()

    await page.getByTestId('clients-search').fill('Гама')
    const saved = page.waitForEvent('download')
    await page.getByTestId('clients-export').click()
    expect((await saved).suggestedFilename()).toBe('клиенти.xlsx')
    expect(sent.export).toEqual({ ids: ['g'], notes: false, lang: 'mk' })
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/client-list-${width}.png` })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })
}
