/* global process, Buffer */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** A contract is signed by its signed copy, not by being looked at, and an annex goes under it (AG-72). */
const USER = '11111111-1111-1111-1111-111111111111'

for (const width of [360, 1280]) {
  test(`a contract is opened, signed with a copy and given an annex (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    const contracts = [{
      id: 'c-1', parentId: null, title: 'Договор за организација', parties: null, status: 'SENT', endsOn: '2027-09-01', responsibleId: null,
      responsible: null, ownerOnly: false, fileName: 'dogovor.docx', signedName: null, signedOn: null, mayDownload: true,
      history: [{ at: '2026-12-01T10:00:00Z', by: 'Ана', what: 'SENT' }, { at: '2026-12-01T09:00:00Z', by: 'Ана', what: 'CREATED' }],
    }]
    await page.route('**/v1/api/**', async (route) => {
      const request = route.request()
      const method = request.method()
      const path = new URL(request.url()).pathname.replace('/v1/api', '')
      const wrapped = (data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data }) })
      if (path === '/crm/contracts/c-1/file') {
        contracts[0].history.unshift({ at: '2026-12-02T09:00:00Z', by: 'Ана', what: 'DOWNLOADED' })
        return route.fulfill({ status: 200, contentType: 'application/octet-stream', body: 'x' })
      }
      if (path === '/crm/contracts/c-1/signed') Object.assign(contracts[0], { status: 'SIGNED', signedName: 'potpisan.pdf', signedOn: '2026-12-03' })
      if (path === '/crm/clients/mira/contracts' && method === 'POST') contracts.push({ ...contracts[0], id: 'c-2', status: 'DRAFT', fileName: null, signedName: null, signedOn: null, history: [], ...request.postDataJSON() })
      if (path.startsWith('/crm/contracts/') || path === '/crm/clients/mira/contracts') return wrapped({ contracts, offers: [] })
      if (path === '/crm/clients/mira') return wrapped({ id: 'mira', kind: 'PERSON', name: 'Мира', notes: null, contacts: [], requests: [], events: [], matches: [] })
      if (path === '/crm/clients' || path === '/crm/leads') return wrapped([])
      if (path === '/me/privileges') return wrapped([{ type: 'AGENCY', owner: true, privileges: ['agency:dashboard', 'agency:crm', 'agency:crm-edit', 'agency:finance'] }])
      return wrapped(null)
    })
    await page.addInitScript(() => {
      localStorage.setItem('cookie_consent', 'declined')
      localStorage.setItem('cookie_consent_version', '2')
    })
    await signIn(page, { userId: USER, eventId: 'none', lang: 'mk', roles: ['AGENCY', 'USER'] })
    await page.goto('/mk/agency/pipeline?view=clients&client=mira')

    const contract = page.getByTestId('contract').first()
    await contract.getByRole('button', { name: 'dogovor.docx' }).click()
    await contract.getByText('Историја').click()
    await expect(contract).toContainText('Преземен документ')
    await expect(contract.locator('.state')).toHaveText('Испратен')

    await page.getByTestId('contract-sign').click()
    await page.getByTestId('signed-file').setInputFiles({ name: 'potpisan.pdf', mimeType: 'application/pdf', buffer: Buffer.from('x') })
    await page.getByTestId('signed-save').click()
    await expect(contract.locator('.state')).toHaveText('Потпишан')

    await page.getByTestId('contract-annex').click()
    await page.getByTestId('contract-title').fill('Анекс 1')
    await page.getByTestId('contract-save').click()
    await expect(page.getByTestId('contract')).toHaveCount(2)
    await expect(page.getByTestId('contract').nth(1)).toContainText('Анекс 1')
    await expect(page.getByTestId('contract-signed-copy')).toHaveCount(1)
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/contracts-${width}.png` })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })
}
