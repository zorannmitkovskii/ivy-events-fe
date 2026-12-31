import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/**
 * The vendor's day on a phone, a tablet and a desktop, in the three languages
 * (VS-16). One test per width and language, and every problem on every screen is
 * listed at once: a missing key or a page that scrolls sideways is a fact about
 * a width, a language and a screen, so the message names all three.
 */

const VENDOR_USER = '33333333-3333-3333-3333-333333333333'
const SCREENS = ['home', 'inbox?inquiry=i-1', 'clients', 'calendar', 'portfolio', 'packages', 'profile', 'microsite', 'team', 'insights', 'plan', 'application']
const WIDTHS = [360, 768, 1440]

const ME = {
  vendorId: 'v-1', slug: 'studio-lumiere', name: 'Studio Lumière', type: 'CATERING', city: 'Скопје',
  capabilities: ['CALENDAR', 'GALLERY', 'MEDIA_LINKS', 'PACKAGES', 'FLOOR_PLANS'], approvalStatus: 'APPROVED',
}
const INQUIRY = {
  id: 'i-1', organizerName: 'Александра Константиновска-Петрова', contactEmail: 'aleksandra.konstantinovska@example.com',
  contactPhone: '+38970111222', eventType: 'Свадба', eventDate: '2027-06-12T12:00:00Z', location: 'Скопје', guestCount: 120,
  requirements: 'Дали сте слободни на 12 јуни и колку би чинело за 120 гости?', status: 'SENT', workflowStatus: 'NEW',
  source: 'IVY', createdAt: '2026-12-24T10:00:00Z',
}
const QUOTE = {
  id: 'q-1', version: 1, status: 'ACCEPTED', title: 'Два термина', note: null, subtotal: 6500, total: 6500, depositAmount: null,
  currency: 'MKD', expiresAt: null, items: [
    { id: 'l-1', description: 'Снимање', quantity: 2, unitPrice: 3000, lineTotal: 6000, optionalAddOn: false },
    { id: 'l-2', description: 'Превоз', quantity: 1, unitPrice: 500, lineTotal: 500, optionalAddOn: false },
  ],
}
const DEAL = { id: 'b-1', eventId: null, title: 'Два термина', startsAt: '2027-06-12T10:00:00Z', endsAt: '2027-06-12T18:00:00Z', stage: 'TENTATIVE', clientConfirmedAt: '2026-12-24T12:00:00Z', vendorConfirmedAt: null }
const PRIVILEGES = [{ type: 'VENDOR', owner: true, privileges: [
  'vendor:overview', 'vendor:inquiries', 'vendor:calendar', 'vendor:portfolio', 'vendor:packages', 'vendor:profile', 'vendor:settings', 'vendor:team',
] }]

async function open(page, lang) {
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route('**/v1/api/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace('/v1/api', '')
    const bare = (data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) })
    const wrapped = (data) => bare({ success: true, message: null, data })
    if (path === '/vendor-portal/me') return bare(ME)
    if (path === '/vendor-portal/home') {
      return wrapped({
        vendor: { id: 'v-1', name: ME.name, type: ME.type, slug: ME.slug, city: ME.city, approvalStatus: 'APPROVED' },
        kpis: { newInquiries: 1, awaitingReply: 2, upcomingEngagements: 1, micrositePublished: false },
        activities: [{ kind: 'INQUIRY_NEW', inquiryId: 'i-1', name: INQUIRY.organizerName, date: '2027-06-12' }],
        readiness: { percent: 75, steps: [{ step: 'BASICS', done: true, missing: [] }] }, upcoming: [],
      })
    }
    if (path === '/vendor-portal/inbox/metrics') return wrapped({ received: 1, answered: 0, unanswered: 1, medianMinutes: null, byWorkflow: { NEW: 1 }, bySource: { MICROSITE: 0, IVY: 1 } })
    if (path === '/vendor-portal/inbox') return wrapped([INQUIRY])
    if (path === '/inquiries/i-1/messages') return wrapped([{ id: 'm-1', authorRole: 'ORGANIZER', authorName: INQUIRY.organizerName, body: INQUIRY.requirements, createdAt: INQUIRY.createdAt }])
    if (path === '/inquiries/i-1/quotes') return wrapped([QUOTE])
    if (path === '/inquiries/i-1/booking') return wrapped(DEAL)
    if (path === '/me/privileges') return wrapped(PRIVILEGES)
    if (path === '/vendor-portal/bookings') return bare([{ ...DEAL, status: 'HELD', agreed: true, inquiryId: 'i-1' }])
    if (['/vendor-portal/packages', '/vendor-portal/floor-plans', '/vendor-portal/users', '/vendor-portal/media'].includes(path)) return bare([])
    return wrapped(null)
  })
  await signIn(page, { userId: VENDOR_USER, eventId: 'none', lang, roles: ['VENDOR', 'USER'] })
}

/** What a person would complain about on this screen, in words. */
const complaints = (page) => page.evaluate(() => {
  const found = []
  const over = document.documentElement.scrollWidth - window.innerWidth
  if (over > 0) {
    const widest = [...document.querySelectorAll('main *')].filter((el) => el.getBoundingClientRect().right > window.innerWidth + 1).slice(0, 3)
      .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]}`)
    found.push(`scrolls sideways by ${over}px (${widest.join(', ')})`)
  }
  const key = document.body.innerText.match(/\b[a-z][A-Za-z]+\.(?:[A-Za-z]+\.)+[A-Za-z_]+\b|\b(?:vendor\w*|deals|quotes|common)\.[a-z]\w+/)
  if (key && !/example\.com|ivyevents/.test(key[0])) found.push(`untranslated key ${key[0]}`)
  for (const el of document.querySelectorAll('main button, main a, main [role="alert"], main label')) {
    const style = getComputedStyle(el)
    const box = el.getBoundingClientRect()
    if (!box.width || style.visibility === 'hidden') continue
    if (style.overflowX === 'hidden' && el.scrollWidth > el.clientWidth + 1) found.push(`cut off: "${el.innerText.trim().slice(0, 40)}"`)
  }
  return found
})

for (const width of WIDTHS) {
  for (const lang of ['mk', 'en', 'sq']) {
    test(`every vendor screen reads whole at ${width}px in ${lang}`, async ({ page }) => {
      test.setTimeout(120_000)
      await page.setViewportSize({ width, height: 850 })
      const problems = []
      page.on('pageerror', (error) => problems.push(`error: ${error.message}`))
      await open(page, lang)
      for (const screen of SCREENS) {
        await page.goto(`/${lang}/vendor/${screen}`)
        await expect(page.locator('main').first()).toBeVisible()
        await page.waitForLoadState('networkidle')
        const name = screen.split('?')[0]
        if (!page.url().includes(`/vendor/${name}`)) problems.push(`${name}: landed on ${page.url()}`)
        problems.push(...(await complaints(page)).map((what) => `${name}: ${what}`))
      }
      expect(problems).toEqual([])
    })
  }
}

for (const width of WIDTHS) {
  test(`cancelling by keyboard and changing your mind keeps the place at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 })
    await open(page, 'mk')
    await page.goto('/mk/vendor/inbox?inquiry=i-1')

    const cancel = page.getByTestId('cancel-booking')
    await cancel.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.keyboard.press('Escape')

    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(cancel).toBeFocused()
    await expect(page).toHaveURL(/inquiry=i-1/)
    await expect(page.getByTestId('booking-stage')).toHaveText('Чека потврда')
    // Said in words, not only by a colour.
    await expect(page.getByTestId('confirm-booking')).toHaveText('Потврди го датумот')
  })
}
