import { test, expect } from '@playwright/test'

/**
 * The review of 29.12.2026, tasks 22, 23, 27, 35, 41 and 46: with a wedding
 * invitation started in this browser, a package picked on the price list for
 * something else is what sign-up is about; and the example story in Albanian.
 */
const json = (body) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
const PACKAGES = {
  GALLERY: [
    { id: 'g1', packageType: 'GALLERY_BASIC', name: 'BASIC', price: 2000, currentPrice: 2000, currency: 'MKD', features: [] },
    { id: 'g2', packageType: 'GALLERY_PREMIUM', name: 'PREMIUM', price: 3000, currentPrice: 3000, currency: 'MKD', features: [] },
  ],
  PROM: [
    { id: 'p1', packageType: 'INV_BASIC', name: 'Покана', price: 790, currentPrice: 790, currency: 'MKD', features: [] },
    { id: 'p2', packageType: 'INV_PRO', name: 'Прослава', price: 1490, currentPrice: 1490, currency: 'MKD', features: [] },
  ],
}

async function visitor(page, { draft = true } = {}) {
  await page.addInitScript((withDraft) => {
    localStorage.setItem('cookie_consent', 'rejected')
    if (!withDraft || localStorage.getItem('onboarding_state_v1')) return
    const at = Date.now()
    localStorage.setItem('onboarding_state_v1', JSON.stringify({ selectedCategory: 'WEDDING', invitationPath: 'invitations/elegant-chateau' }))
    localStorage.setItem('invitation_draft_v1', JSON.stringify({
      version: 1, createdAt: at, updatedAt: at, eventDetails: [], agenda: [], ourStory: [],
      fullPayload: { invitationName: 'invitations/elegant-chateau', eventCategory: 'WEDDING' },
    }))
  }, draft)
  await page.route(/\/v1\/api\//, (r) => r.fulfill(json({ success: true, data: [] })))
  await page.route('**/public/packages/category/*', (r) => r.fulfill(json(PACKAGES[r.request().url().split('/').pop()] || [])))
}

const CASES = [
  ['gallery', 1, 'Самостојна галерија · Premium · 3.000'],
  ['prom', 1, 'Прослава · 1.490'],
]
for (const [draft, width] of [[true, 1366], [true, 390], [false, 1366]]) {
  for (const [category, card, line] of CASES) {
    test(`${category} ${draft ? 'with' : 'without'} an older wedding draft stays in sight at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 })
      await visitor(page, { draft })
      await page.goto(`/mk/packages?category=${category}`)
      await page.getByTestId('plan').nth(card).locator('a.btn').click()
      await expect(page).toHaveURL(/signup/)
      const chosen = page.getByTestId('chosen-plan')
      await expect(chosen).toContainText(line)
      await expect(page.locator('h1')).not.toContainText('покана')
      // A gallery on its own is told about the gallery, whatever was started before.
      const said = category === 'gallery' ? 'поставите вашата галерија' : draft ? 'останува зачувана' : 'ќе ве чека по регистрацијата'
      await expect(page.getByTestId('draft-auth-notice')).toContainText(said)

      await page.reload()
      await expect(chosen).toContainText(line)
      await page.getByRole('link', { name: 'Најави се' }).click()
      await expect(page).toHaveURL(/login/)
      await expect(chosen).toContainText(line)
      await expect(page.locator('h1')).not.toContainText('покана')
      await chosen.getByRole('link').click()
      await expect(page).toHaveURL(new RegExp(`category=${category}`))
    })
  }
}

test('the gallery prices end with choosing a gallery, the others with an invitation', async ({ page }) => {
  await visitor(page, { draft: false })
  await page.goto('/mk/packages?category=gallery')
  await page.getByTestId('pick-gallery').click()
  await expect(page.locator('#plans')).toBeInViewport()
  await expect(page).toHaveURL(/category=gallery/)
  await page.goto('/mk/packages?category=prom')
  await expect(page.getByTestId('plan')).toHaveCount(2)
  await expect(page.getByTestId('pick-gallery')).toHaveCount(0)
})

test('Elegant Chateau tells its example story in Albanian', async ({ page }) => {
  await visitor(page, { draft: false })
  await page.goto('/sq/invitations/elegant-chateau?preview=1&embed=1')
  await expect(page.locator('body')).toContainText('Vjelja e rrushit në Tikvesh', { timeout: 20000 })
  await expect(page.locator('body')).not.toContainText('Гроздобер')
})

test('another language keeps the chosen occasion and the card in view', async ({ page }) => {
  await visitor(page, { draft: false })
  await page.goto('/mk/packages?category=prom')
  const card = page.getByTestId('plan').nth(1)
  await card.scrollIntoViewIfNeeded()
  await expect(card).toContainText('1.490')
  const before = await page.evaluate(() => window.scrollY)
  await page.locator('#menu-language, .lang-button').first().click()
  await page.getByRole('button', { name: 'English' }).first().click()
  await expect(page).toHaveURL(/\/en\/packages\?category=prom/)
  await expect(card).toBeInViewport()
  expect(Math.abs(await page.evaluate(() => window.scrollY) - before)).toBeLessThan(200)
})

for (const lang of ['mk', 'en', 'sq']) {
  for (const [card, plan, price] of [[0, 'basic', /2[.,]000/], [1, 'premium', /3[.,]000/]]) {
    test(`a copied link opens with the ${plan} gallery in a clean profile, and after a refresh (NEW-01, ${lang})`, async ({ page, browser }) => {
      await visitor(page, { draft: false })
      await page.goto(`/${lang}/packages?category=gallery`)
      const href = await page.getByTestId('plan').nth(card).locator('a.btn').getAttribute('href')
      expect(href).toBe(`/${lang}/auth/signup?product=gallery&plan=${plan}`)

      const clean = await (await browser.newContext({ baseURL: new URL(page.url()).origin })).newPage()
      await visitor(clean, { draft: false })
      await clean.goto(href)
      const chosen = clean.getByTestId('chosen-plan')
      await expect(chosen).toContainText(price)
      await clean.reload()
      await expect(chosen).toContainText(price)
      await clean.context().close()
    })
  }
}

test('a package that is not there says so and leads to the choice; an agency is not asked about one (NEW-01)', async ({ page }) => {
  await visitor(page, { draft: false })
  for (const wrong of ['product=gallery&plan=gold', 'product=nema&plan=pro', 'product=gallery']) {
    await page.goto(`/mk/auth/signup?${wrong}`)
    await expect(page.getByTestId('chosen-plan-gone'), wrong).toBeVisible()
    await expect(page.getByTestId('chosen-plan')).toHaveCount(0)
  }
  await page.goto('/mk/auth/signup?product=gallery&plan=premium')
  await expect(page.getByTestId('chosen-plan')).toContainText('3.000')
  const kept = () => page.evaluate(() => JSON.parse(localStorage.getItem('onboarding_state_v1')).selectedPackageType)
  await page.goto('/mk/auth/signup?type=agency')
  await expect.poll(kept).toBe('')
  await expect(page.getByTestId('chosen-plan')).toHaveCount(0)
})

for (const lang of ['mk', 'en', 'sq']) {
  test(`${lang}: the address follows the kind of account, and a copy of it opens the same form (NEW-01)`, async ({ page, browser }) => {
    test.setTimeout(90000)
    const title = () => page.locator('h1').innerText()
    for (const [plan, role, type] of [['basic', 'ORGANIZER', 'agency'], ['premium', 'VENDOR', 'vendor']]) {
      await visitor(page, { draft: false })
      await page.goto(`/${lang}/packages?category=gallery`)
      await page.goto(`/${lang}/auth/signup?product=gallery&plan=${plan}&utm_source=test&email=a%40b.mk`)
      await expect(page.getByTestId('chosen-plan')).toBeVisible()
      await page.locator('.segment', { has: page.locator(`input[value="${role}"]`) }).click()
      await expect(page).toHaveURL(new RegExp(`/${lang}/auth/signup\\?utm_source=test&type=${type}$`))
      await expect(page.getByTestId('chosen-plan')).toHaveCount(0)
      const shown = await title()

      const clean = await (await browser.newContext({ baseURL: new URL(page.url()).origin })).newPage()
      await visitor(clean, { draft: false })
      await clean.goto(page.url())
      await expect(clean.locator('h1')).toHaveText(shown)
      await clean.reload()
      await expect(clean.locator('h1')).toHaveText(shown)
      await expect(clean.getByTestId(`business-intro-${type}`)).toBeVisible()
      await expect(clean.getByTestId('chosen-plan')).toHaveCount(0)
      await expect(clean.locator('form')).not.toContainText(/3[.,]000|2[.,]000/)
      await clean.context().close()

      // Back to a personal account: the package is picked again, not brought back.
      await page.locator('.segment', { has: page.locator('input[value="PERSONAL"]') }).click()
      await expect(page).toHaveURL(new RegExp(`/${lang}/auth/signup\\?utm_source=test$`))
      await expect(page.getByTestId('chosen-plan')).toHaveCount(0)
      await page.goBack()
      await expect(page).toHaveURL(/packages\?category=gallery/)
      // The link of a package is a personal one, whatever was chosen before in this tab.
      await page.goto(`/${lang}/auth/signup?type=${type}`)
      await page.goto(`/${lang}/auth/signup?product=gallery&plan=${plan}`)
      await expect(page.getByTestId('chosen-plan')).toContainText(plan === 'basic' ? /2[.,]000/ : /3[.,]000/)
    }
  })
}
