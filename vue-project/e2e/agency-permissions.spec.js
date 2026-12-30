import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** The owner opens what a colleague may really do and where it comes from (AG-52), on a phone and a desktop. */

const OWNER = '11111111-1111-1111-1111-111111111111'
const IVANA = '22222222-2222-2222-2222-222222222222'
const cell = (level, source, privilege = null, events = 0, of = 0) => ({ level, source, privilege, events, of })

const ACCESS = {
  owner: false,
  rows: [
    { area: 'CLIENTS', view: cell('ALL', 'PRIVILEGE', 'agency:crm'), edit: cell('NONE', 'PRIVILEGE', 'agency:crm-edit'), export: null, approve: cell('NONE', 'PRIVILEGE', 'agency:events-create') },
    { area: 'CLIENT_AMOUNTS', view: cell('NONE', 'PRIVILEGE', 'agency:finance'), edit: cell('NONE', 'PRIVILEGE', 'agency:finance'), export: null, approve: null },
    { area: 'GUESTS', view: cell('ALL', 'EVENTS', null, 2, 2), edit: cell('ALL', 'EVENTS', null, 2, 2), export: cell('SOME', 'EVENTS', null, 1, 2), approve: null },
    { area: 'VENDORS', view: cell('ALL', 'TEAM'), edit: cell('SOME', 'EVENTS', null, 1, 2), export: null, approve: cell('NONE', 'EVENTS', null, 0, 2) },
    { area: 'BUDGET', view: cell('NONE', 'EVENTS', null, 0, 2), edit: cell('NONE', 'EVENTS', null, 0, 2), export: null, approve: null },
    { area: 'BILLING', view: null, edit: null, export: null, approve: cell('NONE', 'PRIVILEGE', 'agency:billing') },
  ],
  events: [{ id: 'e-1', name: 'Марија & Филип', leads: true }, { id: 'e-2', name: 'Матура 2027', leads: false }],
}

for (const [device, width] of [['phone', 390], ['desktop', 1280]]) {
  test(`the owner sees a colleague's real permissions on a ${device}`, async ({ page }) => {
    let saved = null
    await page.setViewportSize({ width, height: 900 })
    await page.route('**/v1/api/**', async (route) => {
      const path = new URL(route.request().url()).pathname.replace('/v1/api', '')
      const wrapped = (data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, message: null, data }) })
      if (path === '/me/privileges') return wrapped([{ type: 'AGENCY', owner: true, privileges: ['agency:dashboard', 'agency:team'] }])
      if (path === '/workspaces/AGENCY/privileges') return wrapped(['agency:crm', 'agency:crm-edit', 'agency:finance', 'agency:events-create', 'agency:billing'])
      if (path === '/workspaces/AGENCY/members') return wrapped([{ userId: IVANA, name: 'Ивана', privileges: ['agency:crm'] }])
      if (path === `/workspaces/AGENCY/members/${IVANA}/access`) return wrapped(ACCESS)
      if (path === `/workspaces/AGENCY/members/${IVANA}/privileges`) { saved = route.request().postDataJSON(); return wrapped(null) }
      return wrapped(null)
    })
    await signIn(page, { userId: OWNER, eventId: 'none', lang: 'mk', roles: ['AGENCY', 'USER'] })
    await page.goto('/mk/agency/privileges')

    await page.getByTestId('member-access').click()
    const matrix = page.locator('.mam')
    await expect(matrix).toContainText('На 1 од 2 настани')
    await expect(matrix).toContainText('Од дозволата „Клиенти: преглед“')
    await expect(matrix).toContainText('Марија & Филип (главен организатор)')
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    if (process.env.SHOTS) await page.locator('.member').screenshot({ path: `${process.env.SHOTS}/ag52-${device}.png` })

    await page.getByLabel('Клиенти: уредување').check()
    await page.getByRole('button', { name: 'Зачувај' }).click()
    await expect.poll(() => saved).toEqual({ privileges: ['agency:crm', 'agency:crm-edit'] })
  })
}
