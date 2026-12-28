import { Buffer } from 'node:buffer'
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'
import { openSection } from './support/editor.js'

/**
 * TD-06 §5 — the editor on a phone.
 *
 * The invitation is full screen; "Customize" opens one bottom sheet with the
 * list of sections, and every section is edited in that sheet — the photo
 * sections too. A tap on the invitation opens the sheet on that section, at
 * half height with the invitation in sight. The sheet has two heights (the
 * handle, or a drag), closes with Escape or a drag down, and gives the focus
 * back to "Customize". Done and the save status are always in sight; nothing
 * scrolls sideways. On a computer the idle save status reads on one line.
 */

const USER = '66666666-6666-6666-6666-666666666666'
const EVENT = '88888888-8888-8888-8888-888888888888'
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64')
const json = (body, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })
const img = (n) => `/e2e-img/story-${n}.png?sig=1`

async function openExistingEvent(page, { lang = 'en' } = {}) {
  await page.addInitScript((l) => {
    localStorage.setItem('cookie_consent', 'rejected')
    localStorage.setItem('lang', l)
  }, lang)
  await page.route('**/v1/api/**', (route) => route.fulfill(json({ success: true, data: null })))
  await page.route('**/public/invitation-templates/category/**', (route) => route.fulfill(json([])))
  await page.route('**/e2e-img/**', (route) => route.fulfill({ status: 200, contentType: 'image/png', body: PNG }))
  await page.route('**/public/invitation-page/**', (route) => route.fulfill(json({
    event: { coupleNames: { bride: 'Ана', groom: 'Марко' }, eventCategory: 'WEDDING', timezone: 'Europe/Skopje' },
    agenda: [], ourStory: [], weddingDetails: [],
    ourStoryImages: [img(1), img(2), img(3), img(4)], collageImages: [],
  })))
  await page.route('**/v1/api/our-stories/with-images**', (route) =>
    route.fulfill(json({ stories: [], images: [img(1), img(2), img(3), img(4)] })))
  await signIn(page, { userId: USER, eventId: EVENT, lang, roles: ['USER'] })
  await page.goto(`/${lang}/invitations/persian-wedding?edit=true&eventId=${EVENT}`)
  await expect(page.getByTestId('mobile-customize')).toBeVisible()
}

const sheetOf = (page) => page.getByTestId('mobile-sheet')
const sideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const scrollLocked = (page) => page.evaluate(() => document.documentElement.classList.contains('ivy-sheet-scroll-lock'))
const focusedTestId = (page) => page.evaluate(() => document.activeElement?.dataset?.testid || null)

/** Drags the sheet's handle by `dy` pixels (down is positive). */
async function dragHandle(page, dy) {
  // The height animates: wait until the handle stands still.
  const handle = page.getByTestId('sheet-handle')
  let box = await handle.boundingBox()
  await expect.poll(async () => {
    const before = box.y
    await page.waitForTimeout(150)
    box = await handle.boundingBox()
    return box.y === before
  }).toBe(true)
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x, y + dy / 2, { steps: 4 })
  await page.mouse.move(x, y + dy, { steps: 4 })
  await page.mouse.up()
}

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('every section of the list opens and is edited in the one sheet, the photo sections too', async ({ page }) => {
    await openExistingEvent(page)
    await page.getByTestId('mobile-customize').click()
    const sheet = sheetOf(page)
    await expect(sheet).toHaveAttribute('data-sheet-height', 'full')

    const keys = await sheet.locator('[data-section-trigger]').evaluateAll((els) => els.map((e) => e.dataset.sectionTrigger))
    expect(keys).toEqual(expect.arrayContaining(['info', 'hero', 'entry', 'details', 'agendaList', 'ourStoryList', 'ourStoryImages', 'rsvp', 'look']))
    for (const key of keys) {
      await openSection(sheet, key)
      await expect(sheet.locator(`[data-open-section="${key}"]`)).toBeVisible()
      // Nothing over the whole page: the sheet is the only dialog.
      await expect(page.getByRole('dialog')).toHaveCount(1)
    }
    await openSection(sheet, 'hero')
    await expect(sheet.getByTestId('photo-panel-hero')).toBeVisible()
    await openSection(sheet, 'ourStoryImages')
    await expect(sheet.getByTestId('photo-panel-story')).toBeVisible()

    // The collage is listed with the gallery opening, and opens in the sheet too.
    await openSection(sheet, 'entry')
    await sheet.locator('[data-open-section="entry"] [data-intro="gallery"]').click()
    await openSection(sheet, 'collage')
    await expect(sheet.getByTestId('photo-panel-collage')).toBeVisible()
    expect(await sideScroll(page)).toBeLessThanOrEqual(0)
  })

  test('a tap on the invitation opens the sheet on that section, at half height — the hero and the story photos too', async ({ page }) => {
    await openExistingEvent(page)
    const sheet = sheetOf(page)

    // The hero (a photo section): the sheet at half height, on the cover photo.
    await page.locator('[data-edit-section="hero"]').tap({ position: { x: 60, y: 420 } })
    await expect(sheet).toHaveAttribute('data-sheet-height', 'half')
    await expect(sheet.locator('[data-open-section="hero"]')).toBeVisible()
    await expect(sheet.getByTestId('photo-panel-hero')).toBeVisible()
    // The focus is in the sheet; the page still scrolls at half height.
    expect(await sheet.evaluate((el) => el.contains(document.activeElement))).toBe(true)
    expect(await scrollLocked(page)).toBe(false)
    await expect(sheet).toHaveAttribute('aria-modal', 'false')

    // With the sheet open at half height, another section of the invitation.
    const details = page.locator('[data-edit-section="details"]')
    await details.evaluate((el) => el.scrollIntoView({ block: 'start' }))
    await details.tap({ position: { x: 40, y: 60 } })
    await expect(sheet.locator('[data-open-section="details"]')).toBeVisible()
    await expect(sheet).toHaveAttribute('data-sheet-height', 'half')

    // Closed, then a story photo: the story's photos.
    await sheet.locator('.mobile-sheet__close').click()
    await expect(sheet).toHaveCount(0)
    const photo = page.locator('[data-edit-section="ourStoryList"] img').first()
    await photo.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await photo.tap()
    await expect(sheet.locator('[data-open-section="ourStoryImages"]')).toBeVisible()
    await expect(sheet.getByTestId('photo-panel-story')).toBeVisible()

    // The same section again after closing: the sheet opens on it again.
    await sheet.locator('.mobile-sheet__close').click()
    await expect(sheet).toHaveCount(0)
    await photo.tap()
    await expect(sheet.locator('[data-open-section="ourStoryImages"]')).toBeVisible()
  })

  test('two heights with the handle; dragging down lowers it, then closes it; up makes it full', async ({ page }) => {
    await openExistingEvent(page)
    await page.getByTestId('mobile-customize').click()
    const sheet = sheetOf(page)
    const handle = page.getByTestId('sheet-handle')

    // Full screen: modal, the page under it does not scroll.
    await expect(sheet).toHaveAttribute('data-sheet-height', 'full')
    await expect(sheet).toHaveAttribute('aria-modal', 'true')
    expect(await scrollLocked(page)).toBe(true)
    const full = (await sheet.boundingBox()).height
    expect(full).toBeGreaterThan(800)

    // The handle: half height, the invitation in sight and scrollable.
    await expect(handle).toHaveAccessibleName('Lower the panel to half the screen')
    await handle.click()
    await expect(sheet).toHaveAttribute('data-sheet-height', 'half')
    await expect(handle).toHaveAccessibleName('Expand the panel to full screen')
    await expect.poll(async () => (await sheet.boundingBox()).height).toBeLessThan(460)
    expect(await scrollLocked(page)).toBe(false)
    await handle.click()
    await expect(sheet).toHaveAttribute('data-sheet-height', 'full')

    // Dragging: down to half, up to full, down twice to close.
    await dragHandle(page, 200)
    await expect(sheet).toHaveAttribute('data-sheet-height', 'half')
    expect(await scrollLocked(page)).toBe(false)
    await dragHandle(page, -150)
    await expect(sheet).toHaveAttribute('data-sheet-height', 'full')
    await dragHandle(page, 200)
    await expect(sheet).toHaveAttribute('data-sheet-height', 'half')
    await dragHandle(page, 200)
    await expect(sheet).toHaveCount(0)
    expect(await scrollLocked(page)).toBe(false)
    await expect(page.getByTestId('mobile-customize')).toBeVisible()

    // A short wobble is a tap, not a drag: the handle switches the height once.
    await page.getByTestId('mobile-customize').click()
    await expect(sheet).toHaveAttribute('data-sheet-height', 'full')
    await dragHandle(page, 3)
    await expect(sheet).toHaveAttribute('data-sheet-height', 'half')
    await expect(sheet).toBeVisible()
  })

  test('Escape closes the sheet and the focus goes back to Customize, also after a tap on the invitation', async ({ page }) => {
    await openExistingEvent(page)
    const sheet = sheetOf(page)
    const customize = page.getByTestId('mobile-customize')

    await customize.click()
    await expect(sheet).toBeVisible()
    await expect(page.getByRole('dialog', { name: 'Edit', exact: true })).toBeVisible()
    expect(await sheet.evaluate((el) => el.contains(document.activeElement))).toBe(true)
    await page.keyboard.press('Escape')
    await expect(sheet).toHaveCount(0)
    expect(await focusedTestId(page)).toBe('mobile-customize')

    // Opened from the invitation, on a section: Escape goes back to the list,
    // then closes the sheet.
    await page.locator('[data-edit-section="hero"]').tap({ position: { x: 60, y: 420 } })
    await expect(sheet.locator('[data-open-section="hero"]')).toBeVisible()
    await expect(sheet.locator('[data-open-section="hero"] [data-testid="section-back"]')).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(sheet.locator('[data-open-section="hero"]')).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(sheet).toHaveCount(0)
    expect(await focusedTestId(page)).toBe('mobile-customize')
  })

  test('Done and the save status are in sight, closed and at both heights', async ({ page }) => {
    await openExistingEvent(page)
    const inView = async (locator) => {
      const box = await locator.boundingBox()
      return !!box && box.y >= 0 && box.y + box.height <= 844 && box.x >= 0 && box.x + box.width <= 390
    }
    // Closed: the floating Done and the status.
    await expect(page.getByTestId('editor-save')).toBeVisible()
    await expect(page.locator('.mobile-save-status [data-testid="save-status"]')).toBeVisible()
    expect(await inView(page.getByTestId('editor-save'))).toBe(true)

    await page.getByTestId('mobile-customize').click()
    const sheet = sheetOf(page)
    for (const height of ['full', 'half']) {
      if (height === 'half') await page.getByTestId('sheet-handle').click()
      await expect(sheet).toHaveAttribute('data-sheet-height', height)
      await openSection(sheet, 'look')
      await expect(sheet.getByTestId('sheet-done')).toHaveText(/Save and exit/)
      await expect(sheet.locator('[data-testid="save-status"]')).toBeVisible()
      expect(await inView(sheet.getByTestId('sheet-done'))).toBe(true)
      expect(await inView(sheet.locator('[data-testid="save-status"]'))).toBe(true)
    }
  })
})

for (const width of [375, 390]) {
  test.describe(`phone ${width}px`, () => {
    test.use({ viewport: { width, height: 812 }, hasTouch: true })

    test('no sideways scrolling with the sheet open, at both heights (mk)', async ({ page }) => {
      await openExistingEvent(page, { lang: 'mk' })
      expect(await sideScroll(page)).toBeLessThanOrEqual(0)
      await page.getByTestId('mobile-customize').click()
      const sheet = sheetOf(page)
      for (const key of ['info', 'look', 'ourStoryImages', 'rsvp']) {
        await openSection(sheet, key)
        await expect(sheet.locator(`[data-open-section="${key}"]`)).toBeVisible()
        expect(await sideScroll(page)).toBeLessThanOrEqual(0)
        expect(await sheet.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
      }
      await page.getByTestId('sheet-handle').click()
      await expect(sheet).toHaveAttribute('data-sheet-height', 'half')
      expect(await sideScroll(page)).toBeLessThanOrEqual(0)
    })
  })
}

test.describe('computer', () => {
  for (const width of [1024, 1280, 1440]) {
    test(`the idle save status next to Done reads on one line at ${width}px (mk)`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.addInitScript(() => {
        localStorage.setItem('cookie_consent', 'rejected')
        localStorage.setItem('lang', 'mk')
      })
      await page.route('**/public/invitation-templates/category/**', (route) => route.fulfill(json([])))
      await page.route('**/v1/api/**', (route) => route.fulfill(json({ success: true, data: null })))
      await page.goto('/mk/invitations/coastal-breeze?new=1&edit=true')
      const text = page.locator('aside.edit-sidebar [data-testid="save-status"] .save-status__text')
      await expect(text).toHaveText('Автоматско зачувување')
      const m = await text.evaluate((el) => {
        const lh = parseFloat(getComputedStyle(el).lineHeight) || 16
        return { height: el.getBoundingClientRect().height, lh, clipped: el.scrollWidth > el.clientWidth }
      })
      expect(m.height).toBeLessThan(m.lh * 1.5)
      expect(m.clipped).toBe(false)
      // Done and the status share the first line.
      const done = await page.locator('aside.edit-sidebar [data-testid="editor-save"]').boundingBox()
      const status = await text.boundingBox()
      expect(Math.abs((done.y + done.height / 2) - (status.y + status.height / 2))).toBeLessThan(6)
    })
  }
})
