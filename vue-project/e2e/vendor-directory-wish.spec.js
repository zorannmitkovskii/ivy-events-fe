/* global process */
import { test, expect } from '@playwright/test'

/** The directory by budget and by day (VD-69). */
const DAY = '2027-06-12'
const card = (n, day, price) => ({ id: `v-${n}`, slug: `studio-${n}`, name: `Студио ${n}`, type: 'PHOTOGRAPHY', city: 'Скопје', day,
  service: { name: 'Цел ден', basis: 'FIXED', price, currency: 'MKD' } })
const ALL = [card(1, 'FREE', 30000), card(2, 'CHECK', 25000), card(3, 'BUSY', 20000)]

for (const width of [1280, 390]) {
  test(`a day says who is free, and a budget too low offers to be dropped (${width})`, async ({ page }) => {
    const asked = []
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
    await page.route('**/v1/api/**', (route) => {
      const url = new URL(route.request().url())
      const path = url.pathname.replace('/v1/api', '')
      const ok = (data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data }) })
      if (path === '/public/vendor-surfaces') return ok({ directory: true, intake: true })
      if (path === '/public/vendors') {
        const query = Object.fromEntries(url.searchParams)
        asked.push(query)
        const content = Number(query.budget || 1e9) < 1000 ? [] : ALL.map((one) => ({ ...one, day: query.date ? one.day : null }))
        return ok({ content, totalElements: content.length, totalPages: 1 })
      }
      if (path === '/public/vendors/cities') return ok(['Скопје'])
      if (path === '/public/vendors/studio-1') return ok({ ...ALL[0], values: {}, fields: [], services: [] })
      if (path === '/public/vendor-types') return ok([{ code: 'PHOTOGRAPHY', active: true }])
      return ok([])
    })
    await page.goto('/mk/vendors')
    await expect(page.getByTestId('directory-results').getByRole('listitem')).toHaveCount(3)
    await expect(page.getByTestId('card-day')).toHaveCount(0)
    await page.getByTestId('directory-date').fill(DAY)
    await page.getByTestId('directory-budget').fill('40000')
    await page.getByTestId('directory-unit').selectOption('PACKAGE')
    await page.getByRole('button', { name: 'Барај' }).click()
    await expect(page.getByTestId('card-day')).toHaveText(['Слободен', 'Терминот е за проверка', 'Зафатен'])
    expect(asked.at(-1)).toMatchObject({ date: DAY, budget: '40000', unit: 'PACKAGE', currency: 'MKD' })
    await expect(page.getByText('Добавувачите со цена по договор не се на листата')).toBeVisible()
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/wish-${width}.png`, fullPage: true })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1)

    await page.getByLabel('Град').selectOption('Скопје')
    await page.getByTestId('directory-budget').fill('500')
    await page.getByRole('button', { name: 'Барај' }).click()
    const ways = page.getByTestId('directory-without')
    await expect(ways.getByRole('button')).toHaveText(['Без „Буџет до“: 3'])
    await ways.getByRole('button').click()
    await expect(page.getByTestId('directory-results').getByRole('listitem')).toHaveCount(3)
    await expect(page).toHaveURL(/city=/)
    await expect(page).not.toHaveURL(/budget/)

    // The day goes along to the request, where it is asked about again.
    await page.getByRole('link', { name: /Студио 1/ }).click()
    await expect(page).toHaveURL(new RegExp(`date=${DAY}`))
  })
}
