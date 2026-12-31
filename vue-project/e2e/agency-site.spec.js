/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session'

/**
 * An agency's public site as a visitor sees it
 * (design/Ivy_Events_Agency_Microsite_Designs.html).
 *
 * <p>The API is stubbed with one site; each layout must draw its own
 * signature section, none may scroll sideways on a phone, and the request
 * form must send what the visitor typed.
 */

const SITE = (model) => ({
  slug: 'ivena',
  name: 'Ivena Agency',
  model,
  city: 'Skopje',
  email: 'hello@ivena.mk',
  imageUrls: {},
  tags: [{ slug: 'konferencii', name: 'Conferences' }],
  content: {
    hero: { eyebrow: 'Event planning', title: 'Events with', titleAccent: 'a clear plan.', text: 'From the first call.', ctaLabel: 'Talk to us', caption: 'Idea · Plan' },
    keywords: ['Private events', 'Corporate meetings', 'Conferences'],
    services: { eyebrow: 'Services', title: 'From concept to the last detail.' },
    serviceItems: [
      { label: '01 / Plan', name: 'Concept', description: 'Goal, budget, schedule.' },
      { label: '02 / People', name: 'Vendors and team', description: 'Partners chosen for the event.' },
    ],
    projects: { eyebrow: 'Realised', title: 'Different formats, the same care.' },
    statement: { eyebrow: 'Approach', title: 'The plan makes room for the event.' },
    chapters: [{ eyebrow: 'Chapter 01', title: 'We start with the goal.', text: 'Guests, context, flow.' }],
    process: { title: 'Three clear steps.' },
    steps: [{ title: 'Talk', description: 'What you plan.' }, { title: 'Proposal', description: 'Scope.' }, { title: 'Plan', description: 'People.' }],
    formats: { title: 'Events with different needs.' },
    formatItems: [{ title: 'Conferences', description: 'Agenda.' }, { title: 'Team days', description: 'Flow.' }],
    contact: { eyebrow: 'New request', title: 'Tell us what you plan.' },
  },
  projects: [
    { id: 'p1', title: 'Annual conference', city: 'Skopje', eventType: 'Conference', published: true, media: [] },
    { id: 'p2', title: 'Summer party', city: 'Ohrid', eventType: 'Corporate', published: true, media: [] },
  ],
})

async function stubSite(page, model, sent = []) {
  await page.route('**/v1/api/**', (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace('/v1/api', '')
    if (path === '/public/agencies/ivena/inquiries' && request.method() === 'POST') {
      sent.push(request.postDataJSON())
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: { received: true } }) })
    }
    const data = path === '/public/agencies/ivena' ? SITE(model) : null
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, message: null, data }) })
  })
}

const SIGNATURE = {
  CLASSIC: '.am-service-grid',
  PORTFOLIO: '.am-tiles',
  EDITORIAL: '.am-chapter',
  CORPORATE: '.am-format-grid',
}

for (const [model, signature] of Object.entries(SIGNATURE)) {
  test(`the ${model} layout draws its own sections and the request form`, async ({ page }) => {
    await stubSite(page, model)
    await page.goto('/en/a/ivena')

    await expect(page.locator(signature).first()).toBeVisible()
    await expect(page.locator('#am-contact form')).toBeVisible()
  })

  test(`the ${model} layout does not scroll sideways on a phone`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await stubSite(page, model)
    await page.goto('/en/a/ivena')
    await expect(page.locator('.agency-site')).toBeVisible()

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow).toBeLessThanOrEqual(0)
  })
}

test('a visitor sends a request, and the agency receives what they typed', async ({ page }) => {
  const sent = []
  await stubSite(page, 'CLASSIC', sent)
  await page.goto('/en/a/ivena')

  const form = page.locator('#am-contact form')
  await form.locator('input[name="name"]').fill('Ana Petrova')
  await form.locator('input[name="email"]').fill('ana@example.com')
  await form.locator('select[name="type"]').selectOption('Conference')
  await form.locator('input[name="date"]').fill('12 October')
  await form.locator('input[name="city"]').fill('Skopje')
  await form.locator('textarea[name="message"]').fill('Annual partner conference.')
  await form.locator('input[name="consent"]').check()
  await form.locator('button[type="submit"]').click()

  await expect(page.locator('.am-form-success')).toBeVisible()
  expect(sent).toHaveLength(1)
  expect(sent[0]).toMatchObject({ name: 'Ana Petrova', type: 'Conference', eventType: 'CORPORATE', wantedDate: null, date: '12 October', consent: true, website: '' })
})

const PIXEL = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%224%22 height=%223%22%3E%3Crect width=%224%22 height=%223%22 fill=%22%23a98%22/%3E%3C/svg%3E'
const RICH = (model) => {
  const site = SITE(model)
  return {
    ...site,
    phone: '070 123 456',
    content: { ...site.content, cities: ['Skopje', 'Ohrid'], languages: ['mk', 'sq'] },
    projects: [
      { id: 'p1', title: 'Vineyard wedding', city: 'Kavadarci', category: 'WEDDING', description: 'A ceremony and a dinner.', media: [{ id: 'm1', url: PIXEL, alt: 'A long table under the vines', caption: 'The table' }] },
      { id: 'p2', title: 'Annual conference', city: 'Skopje', category: 'CONFERENCE', media: [{ id: 'm2', url: PIXEL, alt: 'The stage' }] },
    ],
    testimonials: [{ id: 't1', quote: 'Everything was on time.', author: 'Mira', about: 'Wedding' }],
  }
}

for (const [model] of Object.entries(SIGNATURE)) {
  test(`the ${model} layout shows the albums and the recommendations on a 360 px phone`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 })
    await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
    await stubSite(page, model)
    await page.route('**/public/agencies/ivena?*', (route) => route.fulfill({ json: { success: true, data: RICH(model) } }))
    await page.goto('/mk/a/ivena')

    await expect(page.getByAltText('A long table under the vines')).toBeVisible()
    await page.getByRole('button', { name: 'Конференции' }).click()
    await expect(page.getByAltText('A long table under the vines')).toHaveCount(0)
    await expect(page.locator('#am-testimonials')).toContainText('Everything was on time.')
    await expect(page.getByTestId('site-contact')).toContainText('Ohrid')
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)

    // The keyboard: an unfinished request takes the visitor to the first empty field.
    await page.locator('#am-contact form button[type="submit"]').focus()
    await page.keyboard.press('Enter')
    await expect(page.locator('#am-contact input[name="name"]')).toBeFocused()
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/site-${model}.png`, fullPage: true })
  })
}

test('the previous address leads to the present one', async ({ page }) => {
  await stubSite(page, 'CLASSIC')
  await page.route('**/public/agencies/staro?*', (route) => route.fulfill({ json: { success: true, data: SITE('CLASSIC') } }))
  await page.goto('/en/a/staro')
  await expect(page).toHaveURL(/\/en\/a\/ivena$/)
})

for (const width of [360, 1280]) {
  test(`the owner sees what is not published yet, and the earlier versions (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await signIn(page, { userId: 'u1', roles: ['AGENCY'] })
    const site = { ...RICH('CLASSIC'), saved: true, published: true, changed: true, version: 2, host: 'ivena.ivyevents.mk' }
    site.projects = site.projects.map((project) => ({ ...project, published: true, media: project.media.map((media, i) => (i || project.id === 'p2' ? media : { ...media, approval: 'Mira', approvedAt: '2026-10-12T10:00:00Z' })) }))
    await page.route('**/v1/api/**', (route) => {
      const path = new URL(route.request().url()).pathname.replace('/v1/api', '')
      const data = path === '/me/privileges' ? [{ type: 'AGENCY', owner: true, privileges: [] }]
        : path === '/crm/agency/site' ? site
          : path === '/crm/agency/site/versions' ? [{ number: 2, publishedAt: '2026-12-30T10:00:00Z', live: true }, { number: 1, publishedAt: '2026-12-01T10:00:00Z' }]
            : path === '/crm/leads' ? [] : null
      return route.fulfill({ json: { success: true, data } })
    })
    await page.goto('/mk/agency/site')
    await page.getByRole('tab', { name: 'Проекти' }).click()
    await page.locator('.se-project-head button').nth(2).click()
    await expect(page.locator('.se-photo-state').first()).toContainText('Дозволена')
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/edit-projects-${width}.png`, fullPage: true })
    await page.getByRole('tab', { name: 'SEO' }).click()
    await expect(page.locator('.se-status')).toContainText('не се објавени')
    await expect(page.locator('.se-versions li')).toHaveCount(2)
    await page.getByRole('button', { name: 'SQ', exact: true }).click()
    await expect(page.locator('.se-preview')).toContainText('Punojmë në')
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/edit-publish-${width}.png`, fullPage: true })
  })
}

test('a tag leads to its topic page', async ({ page }) => {
  await stubSite(page, 'CLASSIC')
  await page.goto('/en/a/ivena')

  await expect(page.locator('.am-tags a')).toHaveAttribute('href', '/en/tags/konferencii')
})

test('the whole request can be made from the keyboard, and what was typed survives a failure (AG-117)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
  const sent = []
  await stubSite(page, 'CLASSIC', sent)
  let failing = true
  await page.route('**/public/agencies/ivena/inquiries', (route) => (failing ? route.fulfill({ status: 500, json: { success: false } }) : route.fallback()))
  await page.goto('/en/a/ivena')

  const type = async (text) => { await page.keyboard.type(text); await page.keyboard.press('Tab') }
  await page.locator('#am-contact input[name="name"]').focus()
  await type('Ana Petrova')
  await type('ana@example.com')
  await type('Conference')
  await type('070123456')
  // The day's own parts and its button: on to the next field, whatever the browser puts between.
  while (await page.evaluate(() => document.activeElement.name) === 'wantedDate') await page.keyboard.press('Tab')
  await type('12 October')
  await type('Skopje')
  await type('80')
  await type('Annual partner conference.')
  await expect(page.locator('#am-contact input[name="consent"]')).toBeFocused()
  await page.keyboard.press('Space')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await expect(page.locator('#am-contact .am-error')).toBeVisible()
  await expect(page.locator('#am-contact textarea')).toHaveValue('Annual partner conference.')

  failing = false
  await page.locator('#am-contact form button[type="submit"]').press('Enter')
  await expect(page.locator('.am-form-success')).toBeVisible()
  expect(sent).toHaveLength(1)
  expect(sent[0]).toMatchObject({ type: 'Conference', eventType: 'CORPORATE', city: 'Skopje', guests: 80, website: '' })
})
