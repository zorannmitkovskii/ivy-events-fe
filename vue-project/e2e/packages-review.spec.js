import { test, expect } from '@playwright/test'

/** The review of the price page (29.12.2026): short cards, the way to the galleries, the comparison in parts. */
const GB = 1024 ** 3
const NAMES = [
  [1, 'Дигитална покана со личен текст и слики'], [1, 'Анимирано отворање'], [1, 'Македонски, албански и англиски јазик'], [1, 'Програма на настанот'],
  [1, 'Линк и QR-код за споделување'], [1, 'Save the Date со ист линк'], [1, 'Потврда на присуство (RSVP)'], [1, 'Неограничен број гости'], [1, 'Листа на гости во PDF'],
  [2, 'Сите дизајни за поводот'], [2, 'Избор на бои и фонтови'], [2, 'Увоз од Excel или CSV'], [2, 'Распоред на гости по маси'], [2, 'Интерактивна мапа на салата'],
  [2, 'Пронаоѓање маса со QR-код и име'], [2, 'QR евиденција на гости на влез'], [2, 'Извоз на музички желби за DJ'],
  [3, 'Детален PDF за гости и маси'], [3, 'Буџет и следење трошоци'], [3, 'Задачи, рокови и потсетници'], [3, 'Календар за состаноци и плаќања'],
  [3, 'Вклучена QR галерија до 5 GB · 24 месеци'], [3, 'Приказ на фотографии во живо во салата'], [3, 'Приоритетна поддршка'],
]
const pkg = (packageCategory, packageType, name, price, features, gallery = null) => ({ id: packageType, packageCategory, packageType, name, price, currentPrice: price, currency: 'MKD', features, gallery })
const wedding = (type, name, price, place, gallery) => pkg('WEDDING', type, name, price, NAMES.map(([first, text]) => ({ name: text, nameI18n: { mk: text }, included: first <= place })), gallery)
const room = (gb, accessMonths) => ({ storageBytes: gb * GB, uploadDays: 30, accessMonths })
const line = (name) => ({ name, nameI18n: { mk: name }, included: true })
const PACKAGES = {
  WEDDING: [wedding('INV_BASIC', 'Basic', 2999, 1), wedding('INV_PRO', 'Pro', 4999, 2), wedding('INV_PREMIUM', 'Premium', 8999, 3, room(5, 24))],
  GALLERY: [
    pkg('GALLERY', 'GALLERY_BASIC', 'Basic', 2000, ['До 3 GB слики', 'Прикачување 30 дена', 'Пристап 12 месеци', 'QR-код', 'ZIP'].map(line), room(3, 12)),
    pkg('GALLERY', 'GALLERY_PREMIUM', 'Premium', 3000, ['До 5 GB слики', 'Прикачување 30 дена', 'Пристап 24 месеци', 'ZIP'].map(line), room(5, 24)),
  ],
}

async function prices(page, width) {
  await page.setViewportSize({ width, height: 844 })
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route(/\/v1\/api\//, (r) => r.fulfill({ json: { success: true, data: [] } }))
  await page.route('**/public/packages/category/*', (r) => r.fulfill({ json: PACKAGES[r.request().url().split('/').pop()] || [] }))
  await page.goto('/mk/packages?category=wedding')
  await expect(page.getByTestId('plan')).toHaveCount(3)
}

for (const width of [1366, 390]) {
  test(`a wedding's cards are short and lead to the whole list at ${width}px`, async ({ page }) => {
    await prices(page, width)
    const cards = page.getByTestId('plan')
    for (let i = 0; i < 3; i++) await expect(cards.nth(i).locator('li')).toHaveCount(6)
    if (width > 1020) {
      const boxes = await cards.evaluateAll((all) => all.map((card) => [card, card.querySelector('.btn')].map((el) => { const r = el.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.height)] })))
      expect(new Set(boxes.map(String)).size).toBe(1)
    }
    await cards.nth(1).getByTestId('see-all').click()
    await expect(page.locator('#compare h2')).toBeInViewport()
    await expect(page.locator('.compare tbody tr:not(.section-row)')).toHaveCount(NAMES.length)
    await expect(page.locator('.shared')).toHaveCount(0)
    // The first part is open, another opens on a click.
    await expect(page.getByRole('rowheader', { name: 'Анимирано отворање' })).toBeVisible()
    const finder = page.getByText('Пронаоѓање маса со QR-код и име', { exact: false }).last()
    await expect(finder).toBeHidden()
    await page.getByTestId('compare-hall').click()
    await expect(finder).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })

  test(`"see the galleries" shows their cards, not the middle of the page, at ${width}px`, async ({ page }) => {
    await prices(page, width)
    for (let round = 0; round < 2; round++) {
      await page.getByTestId('gallery-extra').getByRole('button').click()
      await expect(page).toHaveURL(/category=gallery#plans$/)
      await expect(page.getByTestId('plan')).toHaveCount(2)
      await expect.poll(async () => Math.round((await page.locator('#plans').boundingBox()).y)).toBeLessThan(200)
      await expect.poll(async () => Math.round((await page.locator('#plans').boundingBox()).y)).toBeGreaterThanOrEqual(60)
      await expect(page.getByTestId('plan').first().locator('a.btn')).toBeInViewport()
      await expect(page.getByText('Може ли да ја надградам галеријата?')).toBeVisible()
      await expect(page.getByText('Дали печатените покани се вклучени во цената?')).toHaveCount(0)
      await page.locator('[data-category=WEDDING]').click()
      await expect(page.getByTestId('plan')).toHaveCount(3)
    }
  })
}

test('what a wedding with a gallery costs is added up', async ({ page }) => {
  await prices(page, 1366)
  await expect(page.getByTestId('combinations').locator('tbody td')).toHaveText([/4\.999/, /5\.999/, /6\.999/, /7\.999/, /8\.999/])
  await expect(page.getByTestId('combinations-upsell')).toContainText(/За уште 1\.000.* над Pro со галерија од 5 GB/)
})
