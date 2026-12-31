import { test, expect } from '@playwright/test'
import { openSection } from './support/editor.js'
import { tapOpening } from './support/opening.js'

/** TD-07 §7 — the six openings: a tap, "Skip", and a guest who comes back goes straight in. */

const ID = '11111111-1111-4111-8111-111111111111'
const json = (data) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(data) })

async function guest(page, { entry, design = 'coastal-breeze', people = null, collageImages = [], lang = 'mk', bride = 'Елена', groom = 'Игор' }) {
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route('**/v1/api/**', (r) => r.fulfill(json(null)))
  await page.route('**/public/**', (r) => r.fulfill(json(null)))
  await page.route('**/public/invitation-page/**', (r) => r.fulfill(json({
    event: { id: ID, status: 'ACTIVE', date: '2099-06-24', startDate: '2099-06-24T16:00:00+02:00', timezone: 'Europe/Skopje', coupleNames: { bride, groom } },
    invitationName: design, entry, collageImages,
  })))
  if (people) {
    await page.route('**/guest-link/open', (r) => r.fulfill(json({ success: true, data: {
      eventId: ID, people: people.map((name, i) => ({ guestId: `g-${i}`, name, child: false, status: 'INVITED' })),
    } })))
  }
  await page.goto(`/${lang}/invitations/${design}?eventId=${ID}${people ? '&g=code123' : ''}`)
}
const rsvp = (page) => page.locator('#rsvp-section')
const intro = (page) => page.frameLocator('[data-testid="entry-intro"] iframe')

for (const [saved, id] of [
  [{ type: 'envelop', design: 'white-gold-seal' }, 'envelope-crack'],
  [{ type: 'door', design: 'french-doors' }, 'doors'],
  [{ type: 'door', design: 'red-curtain' }, 'curtain'],
  [{ type: 'waves' }, 'waves'],
]) {
  test(`${saved.type} ${saved.design || ''}: drawn as ${id}; one tap opens the invitation`, async ({ page }) => {
    const heavy = []
    page.on('response', (r) => { if (/\.mp4/.test(r.url())) heavy.push(r.url()) })
    await guest(page, { entry: saved })
    await expect(page.locator(`[data-intro="${id}"]`)).toBeVisible()
    await expect(intro(page).locator('#skip')).toBeVisible()
    await expect(rsvp(page)).toBeHidden()
    await tapOpening(page)
    await expect(page.getByTestId('entry-intro')).toHaveCount(0, { timeout: 12000 })
    await expect(rsvp(page)).toBeVisible()
    expect(heavy).toEqual([])
  })
}

test('"Skip" goes straight in, and the next visit has no opening', async ({ page }) => {
  await guest(page, { entry: { type: 'envelope' } })
  await intro(page).locator('#skip').click()
  await expect(rsvp(page)).toBeVisible()
  await page.reload()
  await expect(rsvp(page)).toBeVisible()
  await expect(page.getByTestId('entry-intro')).toHaveCount(0)
})

test('typography: "Skip" and the tap both open it', async ({ page }) => {
  await guest(page, { entry: { type: 'typography' } })
  await expect(page.getByTestId('entry-shell')).toContainText('Елена')
  await page.getByTestId('entry-skip').click()
  await expect(rsvp(page)).toBeVisible()
  await page.evaluate(() => localStorage.removeItem('ivy_entry_seen_11111111-1111-4111-8111-111111111111'))
  await page.reload()
  await page.getByRole('button', { name: 'Допрете за отворање' }).click()
  await expect(page.getByTestId('entry-shell')).toHaveCount(0)
  await expect(rsvp(page)).toBeVisible()
})

test('the gallery opening draws the couple\'s own collage photos', async ({ page }) => {
  const own = ['https://example.test/a.jpg', 'https://example.test/b.jpg', 'https://example.test/c.jpg']
  await page.route('https://example.test/**', (r) => r.fulfill({ status: 204 }))
  await guest(page, { entry: { type: 'gallery', design: 'polaroid' }, collageImages: own })
  await expect(page.getByTestId('entry-collage').locator('img')).toHaveCount(3)
  await expect(page.getByTestId('entry-collage').locator('img').first()).toHaveAttribute('src', own[0])
})

test('an animated design also goes straight in the second time', async ({ page }) => {
  await guest(page, { design: 'ohrid', entry: { type: 'intro', design: 'waves' } })
  await page.frameLocator('[data-testid="animated-intro"] iframe').locator('#skip').click()
  await expect(page.getByTestId('animated-intro')).toBeHidden()
  await page.reload()
  await expect(page.locator('[data-testid="animated-invitation"] iframe').first()).toBeVisible()
  await expect(page.locator('[data-testid="animated-intro"] iframe')).toHaveCount(0)
})

// It was drawn with the design's example names first, then again with the
// couple's: a tap between the two was lost.
for (const design of ['coastal-breeze', 'ohrid']) {
  test(`${design}: the closed opening is drawn once, with the couple's own names`, async ({ page }) => {
    await page.addInitScript(() => {
      window.__openings = []
      new MutationObserver((all) => all.forEach((m) => m.addedNodes.forEach((n) => {
        if (n.tagName === 'IFRAME' && n.closest('[data-testid="entry-intro"], [data-testid="animated-intro"]')) window.__openings.push(n.__ivy.data.bride)
      }))).observe(document, { subtree: true, childList: true })
    })
    await guest(page, { design, entry: null })
    await page.locator('[data-testid="entry-intro"] iframe, [data-testid="animated-intro"] iframe').contentFrame().locator('#skip').waitFor()
    await page.waitForTimeout(1200)
    expect(await page.evaluate(() => window.__openings)).toEqual(['Елена'])
  })
}

test('the editor offers the six and "no animation"', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  await page.addInitScript(() => {
    localStorage.setItem('cookie_consent', 'rejected')
    localStorage.setItem('onboarding_state_v1', JSON.stringify({ selectedCategory: 'WEDDING', eventDetails: {} }))
  })
  await page.route('**/v1/api/**', (r) => r.fulfill(json({ success: true, data: null })))
  await page.goto('/mk/invitations/coastal-breeze?edit=true&new=1')
  const sidebar = page.locator('aside.edit-sidebar')
  await openSection(sidebar, 'entry')
  await expect(sidebar.getByTestId('intro-picker').getByRole('button')).toHaveText(
    ['✓ Плик', 'Врати', 'Завеса', 'Бранови', 'Типографија', 'Галерија со фотографии', 'Без анимација'])
  await sidebar.locator('[data-intro="waves"]').click()
  await expect(page.locator('.intro-entry[data-intro="waves"]')).toBeVisible()
  await sidebar.locator('[data-intro="none"]').click()
  await expect(page.locator('.intro-entry')).toHaveCount(0)
  await expect(sidebar.locator('[data-intro="none"]')).toHaveAttribute('aria-pressed', 'true')
})

for (const [lang, people, dear] of [
  ['mk', ['Агим Морина'], 'Драги Агим,'],
  ['sq', ['Agim', 'Drita'], 'Të dashur Agim dhe Drita,'],
  ['en', ['Ana Petrova'], 'Dear Ana,'],
  ['mk', null, 'Драги гости,'],
]) {
  test(`the couple's initials are on the seal, the guest's name above (${lang}, ${people ? 'own link' : 'shared link'})`, async ({ page }) => {
    await guest(page, { lang, people, entry: { type: 'envelope' } })
    await expect(intro(page).locator('.seal .mono').first()).toHaveText('ЕИ')
    await expect(intro(page).locator('.seal .heart')).toHaveCount(0)
    await expect(intro(page).locator('[data-k="dear"]').first()).toHaveText(dear)
  })
}

for (const [design, entry, frame] of [
  ['coastal-breeze', { type: 'envelope' }, 'entry-intro'],
  ['ohrid', { type: 'intro', design: 'waves' }, 'animated-intro'],
]) {
  test(`${design}: keys pressed inside the opening reach the page around it`, async ({ page }) => {
    await guest(page, { design, entry })
    const skip = page.locator(`[data-testid="${frame}"] iframe`).contentFrame().locator('#skip')
    await skip.focus()
    await page.evaluate(() => { window.__keys = []; window.addEventListener('keydown', (e) => window.__keys.push(e.key)) })
    await page.keyboard.press('Escape')
    await expect.poll(() => page.evaluate(() => window.__keys)).toEqual(['Escape'])
  })
}

/** "Skip" has its place beside the languages: the greeting, the names and the date stay free (R30-10). */
const meet = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
for (const width of [320, 390]) {
  for (const lang of ['mk', 'sq', 'en']) {
    test(`${width} px, ${lang}: "Skip" covers neither the languages nor the words, and nothing is there to edit`, async ({ page }) => {
      await page.setViewportSize({ width, height: 640 })
      for (const entry of [{ type: 'envelope' }, { type: 'typography' }]) {
        await guest(page, { lang, entry, people: ['Александар', 'Магдалена'], bride: 'Александра', groom: 'Константин' })
        const typed = entry.type === 'typography'
        const skip = typed ? page.getByTestId('entry-skip') : intro(page).locator('#skip')
        await expect(skip).toBeVisible()
        await page.waitForTimeout(900)
        const box = await skip.boundingBox()
        expect(box.height).toBeGreaterThanOrEqual(44)
        expect(box.x).toBeGreaterThanOrEqual(0)
        expect(meet(box, await page.getByTestId('invitation-languages').boundingBox())).toBe(false)
        const words = typed ? page.locator('.entry-shell__open :text("Александра")') : intro(page).locator('[data-k="dear"], [data-k="names"], [data-k="dateText"]')
        for (const word of await words.all()) {
          const place = await word.boundingBox()
          if (place) expect(meet(box, place), await word.textContent()).toBe(false)
        }
        await expect(page.locator('.section-edit-btn')).toHaveCount(0)
        await skip.focus()
        await page.keyboard.press('Enter')
        await expect(rsvp(page)).toBeVisible()
        await page.evaluate(() => localStorage.removeItem('ivy_entry_seen_11111111-1111-4111-8111-111111111111'))
      }
    })
  }
}

test('with reduced motion "Skip" and the tap still open it', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 320, height: 640 })
  await guest(page, { entry: { type: 'envelope' } })
  await intro(page).locator('#skip').click()
  await expect(rsvp(page)).toBeVisible()
})
