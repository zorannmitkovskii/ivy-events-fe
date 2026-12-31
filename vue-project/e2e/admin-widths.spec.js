import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** AD-21: the admin's screens on a phone, a tablet and a desktop, light and dark; and the two ways to "Invitations" by keyboard. */
const SCREENS = ['dashboard', 'events', 'packages', 'payments', 'gifts', 'save-the-dates', 'users', 'organizers', 'settings', 'reviews', 'vendor-queue', 'vendor-plans', 'contacts', 'faq',
  'invitation-templates', 'email-templates', 'email-send', 'mail-outbox', 'audit-log', 'blog', 'content-analytics', 'site-analytics', 'tags']
const DESIGNS = Array.from({ length: 24 }, (_, i) => ({ id: `d-${i + 1}`, name: `Дизајн ${i + 1}`, path: `invitations/dizajn-${i + 1}`, eventCategory: i % 2 ? 'BIRTHDAY' : 'WEDDING', active: true, premium: i === 0, thumbnailImage: null }))
const json = (body) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })

async function open(page, theme) {
  const changes = []
  await page.addInitScript((chosen) => {
    localStorage.setItem('cookie_consent', 'rejected')
    localStorage.setItem('ivy-theme', chosen)
  }, theme)
  await page.route('**/v1/api/**', (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace('/v1/api', '')
    if (request.method() !== 'GET') changes.push(`${request.method()} ${path}`)
    if (path === '/invitation-templates/all') return route.fulfill(json(DESIGNS))
    if (path === '/packages' || path.startsWith('/faq') || path.startsWith('/admin/users') || path.startsWith('/events')) return route.fulfill(json([]))
    return route.fulfill(json({ success: true, data: null }))
  })
  await signIn(page, { userId: '11111111-1111-1111-1111-111111111111', eventId: 'none', lang: 'mk', roles: ['ADMIN', 'USER'] })
  return changes
}

/** What an administrator would complain about on this screen, in words. */
const complaints = (page) => page.evaluate(() => {
  const found = []
  const over = document.documentElement.scrollWidth - window.innerWidth
  if (over > 0) found.push(`scrolls sideways by ${over}px`)
  const rgb = (text) => (text.match(/[\d.]+/g) || []).map(Number)
  const light = ([r, g, b]) => [r, g, b].map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0)
  for (const el of document.querySelectorAll('main h1, main h2, main p, main th, main td, main label, main button, main a, nav a')) {
    const text = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join('')
    const box = el.getBoundingClientRect()
    const style = getComputedStyle(el)
    if (!text || !box.width || style.visibility === 'hidden' || el.disabled) continue
    let under = el
    let back = [0, 0, 0, 0]
    while (under) {
      const own = getComputedStyle(under)
      if (own.backgroundImage !== 'none') { back = null; break }
      const colour = rgb(own.backgroundColor)
      if ((colour[3] ?? 1) === 1 && colour.length) { back = colour; break }
      if (colour[3] > 0) { back = null; break }
      under = under.parentElement
    }
    const ink = rgb(style.color)
    if (!back || back[3] === 0 || (ink[3] ?? 1) < 1) continue
    const [a, b] = [light(ink), light(back)].sort((x, y) => y - x)
    const ratio = (a + 0.05) / (b + 0.05)
    if (ratio < 3) found.push(`hard to read (${ratio.toFixed(1)}): "${text.slice(0, 30)}"`)
  }
  return [...new Set(found)]
})

for (const width of [390, 768, 1440]) {
  for (const theme of ['light', 'dark']) {
    test(`every admin screen reads whole at ${width}px, ${theme}`, async ({ page }) => {
      test.setTimeout(150_000)
      await page.setViewportSize({ width, height: 860 })
      const problems = []
      let screen = ''
      page.on('pageerror', (error) => problems.push(`${screen}: error ${error.message}`))
      page.on('console', (line) => { if (/\[intlify\] Not found/.test(line.text())) problems.push(`${screen}: missing text ${line.text().slice(0, 140)}`) })
      await open(page, theme)
      for (screen of SCREENS) {
        await page.goto(`/mk/admin/${screen}`)
        await expect(page.locator('main').first()).toBeVisible()
        await page.waitForLoadState('networkidle')
        if (!page.url().includes(`/admin/${screen}`)) problems.push(`${screen}: landed on ${page.url()}`)
        problems.push(...(await complaints(page)).map((what) => `${screen}: ${what}`))
      }
      if (process.env.SHOTS) for (screen of ['invitation-templates', 'vendor-plans']) { await page.goto(`/mk/admin/${screen}`); await page.waitForLoadState('networkidle'); await page.screenshot({ path: `${process.env.SHOTS}/admin-${screen}-${width}-${theme}.png` }) }
      expect(problems).toEqual([])
    })
  }
}

test('"Events → Invitations" and the shortcut in Settings open the same list, and closing a design returns to the same page of it', async ({ page }) => {
  const changes = await open(page, 'light')
  await page.goto('/mk/admin/events')
  await page.locator('nav.snav a[href$="/admin/invitation-templates"]').press('Enter')
  await expect(page).toHaveURL(/\/mk\/admin\/invitation-templates/)
  await page.goto('/mk/admin/settings')
  await page.locator('main a[href$="/admin/invitation-templates"]').press('Enter')
  await expect(page).toHaveURL(/\/mk\/admin\/invitation-templates/)

  await page.locator('.filter-select').selectOption('BIRTHDAY')
  await page.getByRole('button', { name: /Следна/ }).press('Enter')
  await expect(page.locator('tbody tr')).toHaveCount(2)
  await page.getByRole('button', { name: /Дизајн 24/ }).first().press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('tbody tr')).toHaveCount(2)

  await page.getByRole('button', { name: /Дизајн 24/ }).first().press('Enter')
  await page.getByRole('dialog').getByRole('button', { name: 'Зачувај' }).press('Enter')
  await expect.poll(() => changes).toEqual(['PUT /invitation-templates/d-24'])
  await expect(page.locator('tbody tr')).toHaveCount(2)
})
