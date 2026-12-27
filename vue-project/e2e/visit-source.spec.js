import { test, expect } from '@playwright/test'

/** The link of a post, followed to the editor: what is counted, and only after a yes. */

const json = (data) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(data) })

async function open(page) {
  const sent = []
  await page.exposeFunction('counted', (body) => { sent.push(JSON.parse(body)) })
  await page.addInitScript(() => {
    const real = window.fetch
    window.fetch = (url, options) => {
      if (!String(url).includes('/site-events')) return real(url, options)
      window.counted(options.body)
      return Promise.resolve(new Response('{}'))
    }
  })
  await page.route('**/v1/api/**', (r) => r.fulfill(json({ success: true, data: null })))
  await page.route('**/public/invitation-templates**', (r) => r.fulfill(json([])))
  return sent
}
const steps = (sent) => sent.flatMap((b) => b.events).filter((e) => e.type === 'STEP').map((e) => e.label)

test('a visit from a post keeps its source to the editor, and nothing is kept before a yes', async ({ page }) => {
  const sent = await open(page)
  await page.goto('/?utm_source=Instagram&utm_medium=bio&utm_campaign=zima27')
  await expect(page.getByRole('dialog', { name: /Колачиња/ })).toBeVisible()
  expect(sent).toHaveLength(0)
  expect(await page.evaluate(() => localStorage.getItem('ivy_visit_source'))).toBeNull()

  await page.locator('[data-track="cookie-accept"]').click()
  await page.goto('/mk/invitations/kids-dinosaurs')
  await page.getByTestId('demo-edit-cta').click({ timeout: 20000 })
  await expect(page).toHaveURL(/edit=true/)
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')))

  await expect.poll(() => steps(sent)).toEqual(['design_opened', 'editor_opened'])
  expect(new Set(sent.map((b) => b.source))).toEqual(new Set(['instagram / bio / zima27']))
})

for (const [design, label] of [['kids-dinosaurs', 'Датум на настанот'], ['corp-green', 'Датум на настанот'], ['boho', 'Датум на свадба']]) {
  test(`the date of ${design} is called "${label}"`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
    await open(page)
    await page.goto(`/mk/invitations/${design}?edit=true&new=1`)
    await page.locator('[data-section-trigger="info"]').first().click({ timeout: 20000 })
    await expect(page.getByText(label, { exact: true }).first()).toBeVisible()
  })
}
