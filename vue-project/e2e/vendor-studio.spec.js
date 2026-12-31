import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/**
 * The vendor studio and its public microsite (2026 vendor design).
 *
 * <p>The API is stubbed with the shapes the server answers, so what these
 * specs guard is the browser's half: the grouped sidebar, the inbox's reply
 * and status flow, and an anonymous visitor sending an inquiry from the
 * microsite without signing in.
 */

const VENDOR_USER = '33333333-3333-3333-3333-333333333333'

const ME = {
  vendorId: 'v-1', slug: 'studio-lumiere', name: 'Studio Lumière', type: 'PHOTOGRAPHY',
  instagramUrl: null, capabilities: ['CALENDAR', 'GALLERY', 'MEDIA_LINKS'], approvalStatus: 'APPROVED',
}

const HOME = {
  vendor: { id: 'v-1', name: 'Studio Lumière', type: 'PHOTOGRAPHY', slug: 'studio-lumiere', city: 'Скопје', approvalStatus: 'APPROVED' },
  kpis: { newInquiries: 1, awaitingReply: 2, upcomingEngagements: 1, micrositePublished: false },
  activities: [{ kind: 'INQUIRY_NEW', inquiryId: 'i-1', name: 'Ивана Петрова', date: '2026-10-03' }],
  readiness: { percent: 75, steps: [{ step: 'BASICS', done: true, missing: [] }] },
  upcoming: [],
}

const inquiry = (overrides = {}) => ({
  id: 'i-1', organizerName: 'Ивана Петрова', contactEmail: 'ivana@example.com', eventType: 'Свадба',
  eventDate: '2026-10-03T12:00:00Z', location: 'Скопје', guestCount: 120, requirements: 'Дали сте слободни?',
  status: 'SENT', workflowStatus: 'NEW', source: 'MICROSITE', createdAt: '2026-09-24T10:00:00Z', ...overrides,
})

/** An owner holds every vendor privilege, as the server answers for one. */
const OWNER_PRIVILEGES = [{ type: 'VENDOR', owner: true, privileges: [
  'vendor:overview', 'vendor:inquiries', 'vendor:calendar', 'vendor:portfolio', 'vendor:packages',
  'vendor:profile', 'vendor:settings', 'vendor:team', 'vendor:quotes',
] }]

let calls = []

async function stubPortal(page) {
  calls = []
  let current = inquiry()
  await page.route('**/v1/api/**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace('/v1/api', '')
    const wrapped = (data) => route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ success: true, message: null, data }),
    })
    calls.push(`${request.method()} ${path}`)

    // /me answers bare, like the other vendor-portal reads the layout uses.
    if (path === '/vendor-portal/me') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ME) })
    if (path === '/vendor-portal/home') return wrapped(HOME)
    if (path === '/vendor-portal/inbox/metrics') {
      return wrapped({ received: 1, answered: 0, unanswered: 1, medianMinutes: null, byWorkflow: { NEW: current.workflowStatus === 'NEW' ? 1 : 0 }, bySource: { MICROSITE: 1, IVY: 0 } })
    }
    if (path === '/vendor-portal/inbox') return wrapped([current])
    if (path === '/inquiries/i-1/messages' && request.method() === 'POST') {
      current = { ...current, workflowStatus: 'ANSWERED' }
      return wrapped({ id: 'm-2', authorRole: 'VENDOR', body: 'Слободни сме.' })
    }
    if (path === '/inquiries/i-1/messages') return wrapped([])
    if (path === '/me/privileges') return wrapped(OWNER_PRIVILEGES)
    return wrapped(null)
  })
}

test('the sidebar groups the studio as the design does, with the new inquiry counted', async ({ page }) => {
  await stubPortal(page)
  await signIn(page, { userId: VENDOR_USER, eventId: 'none', lang: 'en', roles: ['VENDOR', 'USER'] })
  await page.goto('/en/vendor')

  await expect(page).toHaveURL(/\/en\/vendor\/home$/)
  const nav = page.locator('.snav')
  await expect(nav.locator('.snav-caption')).toHaveText(['Work', 'Presentation', 'Management'])
  await expect(nav.getByRole('link', { name: /Inquiries/ })).toContainText('1')
  await expect(page.getByText('Reply to Ивана Петрова')).toBeVisible()
})

test('replying in the inbox marks the inquiry answered', async ({ page }) => {
  await stubPortal(page)
  await signIn(page, { userId: VENDOR_USER, eventId: 'none', lang: 'en', roles: ['VENDOR', 'USER'] })
  await page.goto('/en/vendor/inbox')

  await expect(page.locator('.request').first()).toContainText('New')
  await page.getByPlaceholder('Write a short reply…').fill('Слободни сме.')
  await page.getByRole('button', { name: 'Send reply' }).click()

  await expect(page.locator('.request').first()).toContainText('answered')
  expect(calls).toContain('POST /inquiries/i-1/messages')
})

test('a visitor sends an inquiry from the microsite without signing in', async ({ page }) => {
  let sent = null
  await page.route('**/v1/api/**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace('/v1/api', '')
    const wrapped = (data) => route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ success: true, message: null, data }),
    })
    if (path === '/public/microsite') {
      return wrapped({
        profile: { name: 'Studio Lumière', type: 'PHOTOGRAPHY', city: 'Скопје', slug: 'studio-lumiere' },
        theme: 'CLASSIC', canonicalUrl: '/vendors/photography/studio-lumiere', media: [], packages: [],
        sections: { gallery: true, services: true, faq: true }, slug: 'studio-lumiere',
        details: {}, content: { hero: { title: 'Studio Lumière' }, services: [{ name: 'Свадби' }, { name: 'Конференции' }] },
      })
    }
    if (path === '/public/vendors/studio-lumiere/inquiries') {
      sent = request.postDataJSON()
      return wrapped({ received: true })
    }
    return wrapped(null)
  })

  await page.goto('/en/s/studio-lumiere')
  await page.getByRole('link', { name: /Check availability/ }).click()

  const form = page.locator('#ms-contact form')
  await form.getByLabel(/^Name/).fill('Ана')
  await form.getByLabel(/^Email/).fill('ana@example.com')
  await form.getByLabel(/^Event date/).fill('2099-10-03')
  await form.getByLabel(/^City/).fill('Охрид')
  await form.getByLabel(/^Short description/).fill('Свадба за 80 гости.')
  await form.getByLabel(/I agree/).check()
  await form.getByRole('button', { name: /Send inquiry/ }).click()

  await expect(page.getByText('Thank you!')).toBeVisible()
  expect(sent).toMatchObject({ name: 'Ана', email: 'ana@example.com', city: 'Охрид', consent: true, website: '' })
})

for (const [name, viewport] of [['desktop', { width: 1280, height: 850 }], ['phone', { width: 390, height: 844 }]]) {
  test(`a phoned request, its client and the next contact (${name})`, async ({ page }, info) => {
    await page.setViewportSize(viewport)
    await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
    await stubPortal(page)
    const known = [{ clientId: 'c-1', inquiryId: null, kind: 'PERSON', name: 'Ана', phone: '070 123 456', email: null, inquiries: 1 }]
    let phoned = null
    const sent = []
    await page.route('**/v1/api/vendor-portal/**', async (route) => {
      const request = route.request()
      const path = new URL(request.url()).pathname.replace('/v1/api/vendor-portal', '')
      const answer = (data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data }) })
      if (path === '/inbox' && request.method() === 'POST') {
        const body = request.postDataJSON()
        sent.push(body)
        if (!body.clientId) return answer({ inquiry: null, known })
        phoned = inquiry({ id: 'i-9', organizerName: 'Ана', contactEmail: null, contactPhone: '070 123 456', source: 'PHONE', workflowStatus: 'IN_CONVERSATION', service: body.service, requirements: body.details, clientId: 'c-1', askedBy: 'EXTERNAL' })
        return answer({ inquiry: phoned, known: [] })
      }
      if (path === '/inbox' && phoned) return answer([phoned])
      if (path === '/inbox/people') return answer([{ id: 'u-1', name: 'Марко Марковски' }, { id: 'u-2', name: 'Ива Ивова' }])
      if (path === '/inbox/i-9/follow-up') {
        const plan = request.postDataJSON()
        phoned = { ...phoned, followUpOn: plan.on, ownerId: plan.ownerId, ownerName: 'Ива Ивова' }
        return answer(phoned)
      }
      if (path === '/clients/c-1') {
        return answer({ client: { id: 'c-1', kind: 'PERSON', name: 'Ана', phone: '070 123 456', email: null, inquiries: 2, open: 1, booked: 1 }, note: 'Сака џез',
          work: [{ inquiryId: 'i-9', service: 'Свадба', eventDate: '2027-06-12T10:00:00Z', source: 'PHONE', stage: 'IN_CONVERSATION', createdAt: '2026-12-20T10:00:00Z' },
            { inquiryId: 'i-2', service: 'Роденден', eventDate: '2027-02-01T10:00:00Z', source: 'IVY', stage: 'BOOKED', createdAt: '2026-10-20T10:00:00Z', bookingStatus: 'CONFIRMED', bookedFor: '2027-02-01T17:00:00Z' }],
          changes: [{ field: 'phone', was: '070 000 000', became: '070 123 456', by: 'Марко Марковски', at: '2026-12-21T10:00:00Z' }] })
      }
      return route.fallback()
    })
    await signIn(page, { userId: VENDOR_USER, eventId: 'none', lang: 'mk', roles: ['VENDOR', 'USER'] })
    await page.goto('/mk/vendor/inbox')

    await page.getByTestId('enter-inquiry').click()
    await page.getByTestId('entry-name').fill('Ана')
    await page.getByTestId('entry-phone').fill('+38970123456')
    await page.getByLabel('Услуга').last().fill('Свадба')
    await page.getByTestId('entry-save').click()
    await expect(page.getByTestId('entry-known')).toContainText('070 123 456')
    await page.waitForTimeout(400)
    await page.screenshot({ path: info.outputPath('entry.png') })
    await page.getByTestId('entry-same').click()
    await expect(page.getByTestId('entry-known')).toHaveCount(0)
    expect(sent.map((body) => body.clientId ?? null)).toEqual([null, 'c-1'])

    await expect(page.getByTestId('own-entry')).toContainText('070 123 456')
    // Without an e-mail there is nowhere to write to.
    await expect(page.getByTestId('reply-recipient')).toHaveCount(0)
    await page.getByTestId('plan-day').fill('2030-01-15')
    await page.getByTestId('plan-owner').selectOption('u-2')
    await page.getByTestId('plan-save').click()
    await expect(page.getByTestId('plan-save')).toBeDisabled()
    await page.screenshot({ path: info.outputPath('inbox.png'), fullPage: true })

    await page.getByTestId('inquiry-client').getByRole('link').click()
    await expect(page.getByTestId('client-work')).toHaveCount(2)
    await expect(page.getByTestId('client-change')).toContainText('070 000 000 → 070 123 456')
    await page.screenshot({ path: info.outputPath('client.png'), fullPage: true })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  })
}

for (const [name, viewport] of [['desktop', { width: 1280, height: 850 }], ['phone', { width: 390, height: 844 }]]) {
  test(`a package, its price rule and the offer made from it (${name})`, async ({ page }, info) => {
    await page.setViewportSize(viewport)
    await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
    await stubPortal(page)
    let services = []
    let rules = []
    let asked = null
    await page.route('**/v1/api/vendor-portal/**', async (route) => {
      const request = route.request()
      const path = new URL(request.url()).pathname.replace('/v1/api/vendor-portal', '')
      const answer = (data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data }) })
      if (path === '/services' && request.method() === 'POST') services = [{ id: 's-1', archived: false, ...request.postDataJSON() }]
      if (path === '/services' || path === '/price-list') return answer(services)
      if (path === '/price-rules' && request.method() === 'POST') rules = [...rules, { rule: { id: `r-${rules.length}`, published: false, ...request.postDataJSON() }, clashes: rules.length ? ['Сезона'] : [] }]
      if (path.endsWith('/publish')) rules = rules.map((one) => ({ ...one, rule: { ...one.rule, published: true } }))
      if (path.startsWith('/price-rules')) return answer(rules)
      if (path === '/price-list/s-1/price') {
        asked = request.postDataJSON()
        return answer({ lines: [{ kind: 'SERVICE', name: 'Снимање', quantity: 1, unit: null, unitPrice: 20000 }, { kind: 'MORE', name: 'Снимање', quantity: 2, unit: 'HOUR', unitPrice: 2000 }],
          currency: 'MKD', travel: null, total: null, byHand: ['TRAVEL'], used: [rules[0].rule] })
      }
      if (path === '/tags') return answer([])
      if (path === '/profile') return answer({ ...HOME.vendor, description: 'x', profile: {}, capabilities: [] })
      return route.fallback()
    })
    await page.route('**/v1/api/inquiries/i-1/quotes', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"success":true,"data":[]}' }))
    await signIn(page, { userId: VENDOR_USER, eventId: 'none', lang: 'mk', roles: ['VENDOR', 'USER'] })
    await page.goto('/mk/vendor/profile')
    await page.getByRole('tab', { name: /Услуги/ }).click()
    await page.getByTestId('add-service').click()
    await page.getByTestId('service-form').locator('input[required]').first().fill('Снимање')
    await page.getByTestId('service-form').getByLabel('Цена *').fill('20000')
    await page.getByTestId('covers').fill('6')
    await page.getByTestId('extra-price').fill('2000')
    await page.getByTestId('add-extra').click()
    await page.getByTestId('extra-name-0').fill('Албум')
    await page.getByTestId('extra-cost-0').fill('3000')
    await page.screenshot({ path: info.outputPath('service.png'), fullPage: true })
    await page.getByTestId('service-form').getByRole('button', { name: 'Зачувај услуга' }).click()
    await expect(page.getByTestId('service-form')).toHaveCount(0)
    expect(services[0].covered).toEqual({ quantity: 6, unit: 'HOUR', extraPrice: 2000 })
    expect(services[0].extras).toEqual([{ name: 'Албум', price: 3000, unit: null }])

    for (const rule of ['Сезона', 'Јуни']) {
      await page.getByTestId('add-rule').click()
      await page.getByTestId('rule-name').fill(rule)
      await page.getByTestId('rule-amount').fill('25000')
      await page.getByTestId('rule-from').fill('2027-06-01')
      await page.getByTestId('rule-to').fill('2027-09-30')
      await page.getByTestId('rule-form').screenshot({ path: info.outputPath('rule-form.png') })
      await page.getByTestId('save-rule').click()
      await expect(page.getByTestId('rule-form')).toHaveCount(0)
      if (rule === 'Сезона') await page.getByTestId('publish-rule').click()
    }
    await expect(page.getByTestId('rule-clash')).toContainText('Сезона')
    await expect(page.getByTestId('publish-rule')).toBeDisabled()
    await page.screenshot({ path: info.outputPath('rules.png'), fullPage: true })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)

    await page.goto('/mk/vendor/inbox?inquiry=i-1')
    await page.getByTestId('write-quote').click()
    await page.getByTestId('pick-service').selectOption('s-1')
    await page.getByTestId('pick-quantity').fill('8')
    await expect(page.getByTestId('used-rule')).toContainText('Сезона')
    expect(asked).toMatchObject({ quantity: 8, day: '2026-10-03', city: 'Скопје' })
    await page.getByTestId('service-picker').scrollIntoViewIfNeeded()
    await page.getByTestId('service-picker').screenshot({ path: info.outputPath('picker.png') })
    await page.getByTestId('use-price').click()
    await expect(page.getByTestId('item-description-1')).toHaveValue('Снимање: дополнителни часови')
    // Travel has no rule there, so the offer waits for the vendor's own number.
    await page.getByTestId('preview-quote').click()
    await expect(page.getByTestId('send-quote')).toHaveCount(0)
    await expect(page.locator('.editor > .failed')).toContainText('превоз')
  })
}
