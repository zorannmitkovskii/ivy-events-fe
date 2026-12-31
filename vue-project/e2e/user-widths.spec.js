import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'
import { PACKAGES } from './support/packages.js'
import { tapOpening } from './support/opening.js'

/** US-13: the couple's screens and the guest's reply on a phone, a tablet and a desktop, in three languages and by keyboard. */
const EVENT = '13131313-1313-1313-1313-131313131313'
const TABLE = '14141414-1414-1414-1414-141414141414'
const SCREENS = ['overview', 'guests', 'tables', 'tasks', 'budget', 'agenda', 'wedding-details', 'gallery', 'team', 'quotes', 'settings', 'invitation-links', 'invitations', 'packages', 'support']

const GUESTS = [['g-1', 'Александра Константиновска-Петрова', 'CONFIRMED'], ['g-2', 'Марко Петров', 'DECLINED'], ['g-3', 'Миа Петрова', 'PENDING']]
  .map(([id, name, inviteStatus]) => ({ id, name, inviteStatus, numOfGuests: 1, tableNumber: id === 'g-1' ? TABLE : null, email: 'aleksandra.konstantinovska@example.com', phone: '+38970111222', householdKey: 'k', householdName: 'Петрови' }))
const TASK = { id: 't-1', title: 'Потврди го точниот број на гости со ресторанот', status: 'PENDING', priority: 'HIGH', date: '2099-05-12T12:00:00', suggested: false }
const PAGE = (content) => ({ content, totalElements: content.length, totalPages: 1, last: true, number: 0, size: 50 })
const json = (body, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })

async function open(page, lang) {
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route('**/v1/api/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace('/v1/api', '')
    const category = path.match(/\/public\/packages\/category\/(\w+)$/)?.[1]
    if (category) return route.fulfill(json(PACKAGES[category] || []))
    if (path === `/events/${EVENT}`) return route.fulfill(json({ id: EVENT, name: 'Александра & Константин', categoryType: 'WEDDING', status: 'ACTIVE', date: '2099-06-12', location: 'Скопје', invitation: { invitationName: 'coastal-breeze' } }))
    if (path === '/events') return route.fulfill(json([{ id: EVENT, name: 'Александра & Константин', categoryType: 'WEDDING', status: 'ACTIVE' }]))
    if (path.endsWith('/add-ons')) return route.fulfill(json({ success: true, data: { packages: ['INV_PREMIUM'], hasGallery: true, hasPlanning: true, hasManagement: true, hasInvitationExtras: true, galleryUsage: { usedBytes: 1e9, limitBytes: 5e9 }, galleryPeriod: { closed: null, uploadUntil: '2099-07-12', accessUntil: '2101-01-01' }, onSale: [], owned: [], upgradeCredits: {}, notSold: [] } }))
    if (path === '/budget-items') return route.fulfill(json({ budgetId: 'b', name: 'Буџет', currency: 'MKD', plan: 600000, allocated: 620000, agreed: 620000, paid: 120000, unallocated: 0, overBy: 20000, debt: 500000,
      overruns: [{ reason: 'NOT_PLANNED', amount: 620000, items: ['e'] }],
      items: [{ id: 'e', category: 'PHOTOGRAPHY', name: 'Студио за фотографија', vendorName: 'Студио', responsible: 'Ивана', note: null, planned: null, agreed: 620000, paid: 120000, debt: 500000, dueDate: '2026-01-01', overdue: true, fromBooking: false, payments: [{ id: 'p', kind: 'ADVANCE', amount: 120000, paidOn: '2025-12-01', note: null }] }] }))
    if (path === '/budgets/summary') return route.fulfill(json({ id: 'b', amount: 600000, remainAmount: 480000, currency: 'MKD', expensesByCategory: [{ category: 'PHOTOGRAPHY', totalAmount: 120000, expenses: [{ id: 'e', name: 'Студио за фотографија', amount: 120000, category: 'PHOTOGRAPHY' }] }] }))
    if (path === '/event-tables') return route.fulfill(json([{ id: TABLE, title: 'Маса на младенците', maxGuest: 10, assignedGuests: 1 }]))
    if (path === '/guests/count') return route.fulfill(json({ total: 3, adults: 3, children: 0 }))
    if (path === '/guests/status') return route.fulfill(json({ confirmed: 1, declined: 1, awaitingReply: 1, notInvited: 0 }))
    if (path === '/guests/perTable') return route.fulfill(json(GUESTS.slice(0, 1)))
    if (path === '/guests/page' || path === '/guests/households') return route.fulfill(json(PAGE(GUESTS)))
    if (path === '/guests') return route.fulfill(json(GUESTS))
    if (path === '/tasks') return route.fulfill(json([TASK]))
    if (path.endsWith('/invites')) return route.fulfill(json({ success: true, data: [{ code: 'ABCDEFGH2345', role: 'ADMIN', claimed: false, state: 'OPEN', mayEdit: true, expiresAt: '2099-01-07T10:00:00' }] }))
    return route.fulfill(json({ success: true, data: null }))
  })
  await page.route('**/public/media**', (route) => route.fulfill(json({ success: true, data: PAGE([]) })))
  await signIn(page, { userId: '12121212-1212-1212-1212-121212121212', eventId: EVENT, lang, roles: ['USER'], packages: ['INV_PREMIUM'] })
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
  const key = document.body.innerText.match(/\b[a-z][A-Za-z]+\.(?:[A-Za-z]+\.)+[A-Za-z_]+\b|\b(?:overview|guests|budget|gallery|collaborators|settings|common|tasks)\.[a-z]\w+/)
  if (key && !/example\.com|ivyevents|localhost/.test(key[0])) found.push(`untranslated key ${key[0]}`)
  for (const el of document.querySelectorAll('main button, main a, main [role="alert"], main label')) {
    const style = getComputedStyle(el)
    const box = el.getBoundingClientRect()
    if (!box.width || style.visibility === 'hidden') continue
    if (style.overflowX === 'hidden' && el.scrollWidth > el.clientWidth + 1) found.push(`cut off: "${el.innerText.trim().slice(0, 40)}"`)
  }
  return found
})

for (const width of [360, 768, 1440]) {
  for (const lang of ['mk', 'en', 'sq']) {
    test(`every screen of the couple reads whole at ${width}px in ${lang}`, async ({ page }) => {
      test.setTimeout(120_000)
      await page.setViewportSize({ width, height: 850 })
      const problems = []
      page.on('pageerror', (error) => problems.push(`error: ${error.message}`))
      page.on('console', (line) => { if (/\[intlify\] Not found/.test(line.text())) problems.push(`missing text: ${line.text().slice(0, 140)}`) })
      await open(page, lang)
      for (const screen of SCREENS) {
        await page.goto(`/${lang}/dashboard/events/${screen}`)
        await expect(page.locator('main').first()).toBeVisible()
        await page.waitForLoadState('networkidle')
        if (!page.url().includes(`/events/${screen}`)) problems.push(`${screen}: landed on ${page.url()}`)
        problems.push(...(await complaints(page)).map((what) => `${screen}: ${what}`))
        if (process.env.SHOTS && lang === 'mk') await page.screenshot({ path: `${process.env.SHOTS}/${width}-${screen}.png`, fullPage: true })
      }
      expect([...new Set(problems)]).toEqual([])
    })
  }
}

for (const width of [360, 1440]) {
  test(`a dialog opened by keyboard gives the focus back at ${width}px, with its buttons above the phone's keyboard`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 })
    await open(page, 'mk')
    for (const [screen, name] of [['budget', /Додај трошок/], ['guests', /Додади гостин/], ['tasks', /Додади задача/]]) {
      await page.goto(`/mk/dashboard/events/${screen}`)
      const opener = page.locator('main').getByRole('button', { name }).first()
      await opener.focus()
      await page.keyboard.press('Enter')
      const dialog = page.getByRole('dialog')
      await expect(dialog, screen).toBeVisible()
      // The keyboard of a phone leaves about half of the screen.
      if (width === 360) {
        await page.setViewportSize({ width, height: 420 })
        const save = dialog.getByRole('button', { name: /Зачувај|Додај|Додади|Креирај/ }).last()
        await save.scrollIntoViewIfNeeded()
        await expect(save, `${screen}: save`).toBeInViewport({ ratio: 1 })
        await page.setViewportSize({ width, height: 850 })
      }
      await page.keyboard.press('Escape')
      await expect(dialog, screen).toHaveCount(0)
      await expect(opener, `${screen}: focus`).toBeFocused()
    }
  })
}

async function openInvitation(page, design) {
  await page.setViewportSize({ width: 360, height: 780 })
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  const sent = []
  await page.route('**/v1/api/**', (route) => route.fulfill(json({ success: true, data: null })))
  await page.route('**/public/guests', (route) => { sent.push(route.request().postDataJSON()); return route.fulfill(json({ received: true })) })
  await page.route('**/public/invitation-page/**', (route) => route.fulfill(json({
    event: { id: EVENT, status: 'ACTIVE', rsvpOpen: true, date: '2099-06-12', timezone: 'Europe/Skopje', eventCategory: 'WEDDING', coupleNames: { brideName: 'Ана', groomName: 'Марко' } },
    invitationName: design, rsvpConfig: { customQuestions: [{ id: 'q-1', text: 'Песна?', options: [] }] }, sectionVisibility: { entry: false },
  })))
  await page.goto(`/mk/invitations/${design}?eventId=${EVENT}`)
  return sent
}

const toEnglish = async (page) => {
  await page.getByTestId('invitation-languages').getByRole('link', { name: 'English' }).click()
  await expect(page).toHaveURL(new RegExp(`/en/invitations/.*eventId=${EVENT}`))
}

test('a guest changes the language half way: the event, the day and what was typed stay, and the reply goes out', async ({ page }) => {
  const sent = await openInvitation(page, 'coastal-breeze')
  await tapOpening(page)
  const form = page.locator('form.form')
  await form.locator('label.radio-card', { has: page.locator('input[value="accept"]') }).click()
  await form.locator('.guest-card input[type=text]').first().fill('Ана Петрова')
  await form.locator('.add-guest-btn').click()
  await form.locator('.guest-card').nth(1).locator('input[type=text]').first().fill('Марко Петров')
  await form.locator('textarea').last().fill('Со нетрпение!')
  await toEnglish(page)
  await expect(page.locator('body')).toContainText('June 12')
  await expect(form.locator('.guest-card')).toHaveCount(2)
  await expect(form.locator('.guest-card input[type=text]').first()).toHaveValue('Ана Петрова')
  await expect(form.locator('textarea').last()).toHaveValue('Со нетрпение!')

  await page.setViewportSize({ width: 360, height: 400 })
  const submit = form.locator('button.submit-btn')
  await submit.scrollIntoViewIfNeeded()
  await expect(submit).toBeInViewport({ ratio: 1 })
  await submit.click()
  await expect(page).toHaveURL(/rsvp-success/)
  expect(sent[0]).toMatchObject({ eventId: EVENT, guests: [{ name: 'Ана Петрова' }, { name: 'Марко Петров' }] })
})

test('an animated invitation keeps the typed reply over a change of language too, and only once', async ({ page }) => {
  const sent = await openInvitation(page, 'agate')
  const form = page.frameLocator('iframe.animated__frame').first().locator('form')
  await page.locator('[data-testid=animated-intro] iframe').contentFrame().locator('body').click({ force: true })
  await expect(page.getByTestId('animated-intro')).toBeHidden({ timeout: 20_000 })
  await form.locator('[data-a=yes]').click()
  await form.locator('input[name=name]').fill('Ана Петрова')
  await form.locator('.pk-add').click()
  await form.locator('input[name=n1]').fill('Миа Петрова')
  await form.locator('select[name=c1]').selectOption('1')
  await form.locator('[data-question] input').fill('Јовано, Јованке')
  await toEnglish(page)
  await expect(form.locator('input[name=n1]')).toHaveValue('Миа Петрова')
  await expect(form.locator('[data-a=yes]')).toHaveAttribute('aria-pressed', 'true')
  await form.locator('[type=submit]').click()
  await expect.poll(() => sent.length).toBe(1)
  expect(sent[0]).toMatchObject({ eventId: EVENT, guests: [{ name: 'Ана Петрова' }, { name: 'Миа Петрова', isChild: true }] })
  expect(JSON.stringify(sent[0])).toContain('Јовано, Јованке')

  await page.reload()
  await expect(form.locator('input[name=name]')).toHaveValue('')
})
