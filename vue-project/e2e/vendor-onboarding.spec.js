/* global process */
import { test, expect } from '@playwright/test'
import { Buffer } from 'node:buffer'
import { fakeToken, signIn } from './support/session.js'

/**
 * A vendor from signup to a public profile (FD-05), in the browser: the form,
 * the confirmed address, the draft with what it still needs, the review and
 * its answers. IAM, Keycloak and the API are stubbed with the server's shapes.
 */

const USER = '33333333-3333-3333-3333-333333333333'
const EMAIL = 'ana@foto.mk'

const field = (key, labelKey, required = true, kind = 'TEXT') => ({ key, kind, required, labelKey })
const FIELDS = [
  field('name', 'vendor.field.name'), field('description', 'vendor.field.description', true, 'LONG_TEXT'),
  field('city', 'vendor.field.city'), field('styles', 'vendor.field.styles'),
  field('deliveryDays', 'vendor.field.deliveryDays', true, 'NUMBER'),
]

const json = (route, body, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
const ok = (route, data) => json(route, { success: true, message: null, data })

function tokens(roles) {
  const [head, payload, end] = fakeToken({ sub: USER, roles }).split('.')
  const claims = { ...JSON.parse(Buffer.from(payload, 'base64url').toString()), email: EMAIL }
  const token = [head, Buffer.from(JSON.stringify(claims)).toString('base64url'), end].join('.')
  return { access_token: token, refresh_token: 'r', id_token: token, expires_in: 300 }
}

/** The server's side, small: one vendor whose status and gaps the test moves. */
async function stub(page, initial = {}) {
  const state = {
    vendor: null, status: 'DRAFT', note: null, starts: [], startFails: false, events: [],
    missing: [{ key: 'description', section: 'BASICS' }, { key: 'styles', section: 'TRADE' }, { key: 'photos', section: 'PORTFOLIO' }],
    ...initial,
  }
  const view = () => ({
    id: 'v-1', name: state.vendor.name, type: state.vendor.type, slug: 'foto-ana', approvalStatus: state.status,
    reviewNote: state.note, completeness: 40, fields: FIELDS, values: { name: state.vendor.name, city: state.vendor.city },
    missing: state.missing, toFix: state.toFix, draft: state.draft, editable: state.draft?.state !== 'SUBMITTED' && ['DRAFT', 'CHANGES_REQUESTED', 'APPROVED'].includes(state.status),
  })
  const roles = () => (state.vendor ? ['VENDOR', 'USER'] : ['USER'])

  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
  await page.route('**/v1/api/**', (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace('/v1/api', '')
    const app = '/vendor-portal/application'
    if (path === '/public/catalog/vendor-types' || path.endsWith('vendor-types')) {
      return ok(route, ['PHOTOGRAPHY', 'CATERING', 'OTHER'].map((code) => ({ code, capabilities: [] })))
    }
    if (path === `${app}/start`) {
      if (state.startFails) return json(route, { success: false }, 503)
      state.vendor = request.postDataJSON()
      state.starts.push(state.vendor)
      return ok(route, view())
    }
    if (path === `${app}/draft/submit`) { state.draft = { ...state.draft, state: 'SUBMITTED' }; return ok(route, view()) }
    if (path === `${app}/visibility`) { state.draft = { ...state.draft, withdrawn: !request.postDataJSON().visible }; return ok(route, view()) }
    if (path === '/vendor-portal/services') return ok(route, state.services ?? [])
    if (path === `${app}/submit`) { state.status = 'SUBMITTED'; return ok(route, view()) }
    if (path === `${app}/restart`) { state.status = 'DRAFT'; state.note = null; return ok(route, view()) }
    if (path === app) return state.vendor ? ok(route, view()) : json(route, { success: false }, 403)
    if (path === '/vendor-portal/me') {
      return state.vendor
        ? json(route, { vendorId: 'v-1', slug: 'foto-ana', name: state.vendor.name, type: state.vendor.type, capabilities: ['GALLERY'], approvalStatus: state.status })
        : json(route, { success: false }, 403)
    }
    if (path === '/vendor-portal/home') {
      return ok(route, {
        vendor: { id: 'v-1', name: state.vendor?.name, approvalStatus: state.status },
        kpis: { newInquiries: 0, awaitingReply: 0, upcomingEngagements: 0, micrositePublished: false },
        activities: [], readiness: { percent: 40, steps: [] }, upcoming: [],
      })
    }
    if (path === '/vendor-portal/profile') return ok(route, { name: state.vendor?.name, approvalStatus: state.status, faq: [] })
    if (path === '/vendor-portal/media') return json(route, [])
    if (path === '/me/privileges') {
      return ok(route, state.vendor ? [{ type: 'VENDOR', owner: true, privileges: ['vendor:overview', 'vendor:portfolio', 'vendor:profile', 'vendor:settings', 'vendor:team'] }] : [])
    }
    if (path.includes('/tags')) return ok(route, [])
    if (path === '/events') return json(route, state.events)
    return ok(route, null)
  })
  await page.route('**/public/users/register', (route) => {
    state.registered = route.request().postDataJSON()
    return json(route, { username: 'ana' })
  })
  await page.route('**/public/auth/verify-email', (route) => json(route, { status: 'verified' }))
  await page.route('**/public/users/login', (route) => json(route, tokens(roles())))
  await page.route('**/assign-role**', (route) => json(route, {}))
  await page.route('**/protocol/openid-connect/token', (route) => json(route, tokens(roles())))
  return state
}

async function fillBusiness(page) {
  await page.getByLabel('Име на бизнисот').fill('Фото Ана')
  await page.getByTestId('vendor-type').selectOption('PHOTOGRAPHY')
  await page.getByLabel('Град').fill('Скопје')
  await page.getByLabel(/^Телефон/).fill('070123456')
}

async function signUp(page) {
  await page.goto('/mk/become-vendor')
  await expect(page).toHaveURL(/\/mk\/auth\/signup\?type=vendor/)
  await fillBusiness(page)
  await page.getByLabel('Име', { exact: true }).fill('Ана')
  await page.getByLabel('Презиме').fill('Ивановска')
  await page.getByLabel('Е-пошта').fill(EMAIL)
  await page.getByLabel('Лозинка', { exact: true }).fill('Lozinka1!')
  await page.getByLabel('Потврди Лозинка').fill('Lozinka1!')
  await page.locator('input[type="checkbox"]').first().check()
  await page.locator('form button[type="submit"]').click()
  // A vendor enters the code first: the server opens the portal profile only
  // for a confirmed e-mail (403 before it). Other accounts are signed in
  // straight away; see signup-agency.spec.js.
  await expect(page).toHaveURL(/\/mk\/auth\/verify-email/)
  await page.locator('form.auth-form .field__input').fill('123456')
  await page.locator('form.auth-form button[type="submit"]').click()
  await expect(page).not.toHaveURL(/\/auth\/(signup|verify-email)/)
}

const signedIn = (page, roles, lang = 'mk') => signIn(page, { userId: USER, eventId: 'none', lang, roles })
const vendor = { name: 'Фото Ана', type: 'PHOTOGRAPHY', city: 'Скопје' }

test('signing up as a vendor opens the portal with a draft and what it still needs', async ({ page }) => {
  const state = await stub(page)
  await signUp(page)

  await expect(page).toHaveURL(/\/mk\/vendor\/home/)
  expect(state.registered).toMatchObject({ accountType: 'PERSONAL', email: EMAIL, lastName: 'Ивановска' })
  expect(state.starts).toEqual([{ ...vendor, phone: '070123456', lang: 'mk' }])

  const banner = page.getByTestId('vendor-status')
  await expect(banner).toContainText('Профилот е нацрт')
  await expect(banner.getByRole('listitem')).toHaveText(['Опис', 'Стилови', 'Најмалку 3 фотографии'])
  await expect(banner.getByRole('button', { name: 'Поднеси за одобрување' })).toBeDisabled()
  await banner.getByRole('link', { name: 'Најмалку 3 фотографии' }).click()
  await expect(page).toHaveURL(/\/mk\/vendor\/portfolio/)
})

test('a profile that could not be opened is offered again with everything filled in', async ({ page }) => {
  const state = await stub(page, { startFails: true })
  await signUp(page)

  await expect(page).toHaveURL(/\/mk\/become-vendor\?retry=1/)
  await expect(page.getByTestId('become-vendor-error')).toBeVisible()
  await expect(page.getByLabel('Име на бизнисот')).toHaveValue('Фото Ана')

  state.startFails = false
  await page.getByRole('button', { name: 'Отвори профил' }).click()
  await expect(page).toHaveURL(/\/mk\/vendor\/home/)
  expect(state.starts).toHaveLength(1)
})

test('a couple becomes a vendor too and keeps its event', async ({ page }) => {
  await stub(page, { events: [{ id: 'e-1', categoryType: 'WEDDING', status: 'DRAFT' }] })
  await signedIn(page, ['USER'])
  await page.goto('/mk/become-vendor')
  await fillBusiness(page)
  await page.getByRole('button', { name: 'Отвори профил' }).click()

  await expect(page).toHaveURL(/\/mk\/vendor\/home/)
  await expect(page.getByRole('link', { name: 'Мои настани' })).toHaveAttribute('href', '/mk/dashboard/events/overview')
})

test('submitting locks the profile and the portfolio', async ({ page }) => {
  await stub(page, { vendor, missing: [] })
  await signedIn(page, ['VENDOR', 'USER'])
  await page.goto('/mk/vendor/profile')

  const banner = page.getByTestId('vendor-status')
  await banner.getByRole('button', { name: 'Поднеси за одобрување' }).click()
  await expect(banner).toContainText('Профилот чека преглед')
  await expect(page.getByTestId('profile-locked')).toBeVisible()
  await expect(page.locator('.profile-form input').first()).toBeDisabled()
  await expect(page.locator('.profile-form button[type="submit"]')).toBeDisabled()

  await page.goto('/mk/vendor/portfolio')
  await expect(page.getByTestId('portfolio-locked')).toBeVisible()
  await expect(page.locator('input[type="file"]')).toHaveCount(0)
})

test('a rejected vendor reads the reason and starts again', async ({ page }) => {
  await stub(page, { vendor, status: 'REJECTED', note: 'Фотографиите се туѓи.' })
  await signedIn(page, ['VENDOR', 'USER'])
  await page.goto('/mk/vendor/home')

  const banner = page.getByTestId('vendor-status')
  await expect(banner).toContainText('Фотографиите се туѓи.')
  await banner.getByRole('button', { name: 'Почни одново' }).click()
  await expect(banner).toContainText('Профилот е нацрт')
})

test('a returned profile links straight to what to put right (VD-05)', async ({ page }) => {
  await stub(page, { vendor, status: 'CHANGES_REQUESTED', note: 'Додајте слики', missing: [], toFix: ['photos'] })
  await signedIn(page, ['VENDOR', 'USER'])
  await page.goto('/mk/vendor/home')
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/vd05b.png` })
  await page.getByTestId('to-fix').getByRole('link', { name: 'Фотографии' }).click()
  await expect(page).toHaveURL(/\/mk\/vendor\/portfolio/)
})

test('changes to a public profile are sent for approval, and it can be taken down and back (VD-10)', async ({ page }) => {
  await stub(page, {
    vendor, status: 'APPROVED', missing: [], draft: { state: 'EDITING', changed: ['description'], newPhotos: 0, withdrawn: false },
    services: [{ id: 's-1', name: 'Цел ден', basis: 'FIXED', price: 45000, currency: 'MKD', pricePublic: true, internalPrice: 30000, archived: false }],
  })
  await signedIn(page, ['VENDOR', 'USER'])
  await page.goto('/mk/vendor/profile?tab=services')
  const banner = page.getByTestId('vendor-draft')
  await expect(banner).toContainText('Имате измени што не се јавни')
  await expect(page.getByTestId('services-editor')).toContainText('Цел ден')
  await page.getByTestId('add-service').click()
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/vd10a.png`, fullPage: true })
  await banner.getByTestId('submit-draft').click()
  await expect(banner).toContainText('Измените чекаат одобрување')
  await expect(page.getByTestId('profile-locked')).toBeVisible()

  await page.getByTestId('withdraw').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Повлечи го профилот' }).click()
  await expect(banner).toContainText('Профилот е повлечен')
  await banner.getByTestId('republish').click()
  await expect(banner).not.toContainText('Профилот е повлечен')
})

for (const width of [390, 1280]) {
  test(`an older window does not save over a newer profile, and keeps what was typed (VST-01, ${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await stub(page, { vendor, status: 'APPROVED', missing: [] })
    let saved = { name: 'Фото Ана', description: 'Прв опис', tagline: 'Тивко', city: 'Скопје', approvalStatus: 'APPROVED', faq: [], version: '1' }
    const puts = []
    await page.route('**/v1/api/vendor-portal/profile', (route) => {
      if (route.request().method() !== 'PUT') return ok(route, saved)
      const sent = route.request().postDataJSON()
      puts.push(sent)
      if (sent.version !== saved.version) return json(route, { success: false, data: { errorCode: 'CONFLICT_PROFILE_CHANGED', status: 409, detail: 'Сменето' } }, 409)
      saved = { ...saved, ...sent, version: String(Number(saved.version) + 1) }
      return ok(route, saved)
    })
    await signedIn(page, ['VENDOR', 'USER'])
    await page.goto('/mk/vendor/profile')
    const description = page.getByLabel(/^Опис/).first()
    await expect(description).toHaveValue('Прв опис')

    // Somebody else saves and is approved while this window stays open.
    saved = { ...saved, description: 'Одобрен опис', tagline: 'Ново мото', version: '2' }
    await description.fill('Мој опис')
    const save = page.locator('.profile-form button[type="submit"]')
    await save.click()
    const changed = page.getByTestId('profile-changed')
    await expect(changed).toContainText('Вашите измени не се зачувани')
    await expect(description).toHaveValue('Мој опис')
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/vst01a-${width}.png`, fullPage: true })

    await changed.getByRole('button', { name: 'Вчитај ја новата верзија' }).click()
    await expect(description).toHaveValue('Одобрен опис')
    await expect(changed.locator('li')).toHaveCount(1)
    await expect(changed).toContainText('Мој опис')
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/vst01b-${width}.png`, fullPage: true })
    await changed.getByRole('button', { name: /Стави го мојот текст/ }).click()
    await expect(description).toHaveValue('Мој опис')
    await save.click()
    await expect(page.locator('.saved')).toBeVisible()
    // What the other one wrote elsewhere is still there.
    expect(puts.at(-1)).toMatchObject({ description: 'Мој опис', tagline: 'Ново мото', version: '2' })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })
}

test('an approved vendor sees no banner', async ({ page }) => {
  await stub(page, { vendor, status: 'APPROVED', missing: [] })
  await signedIn(page, ['VENDOR', 'USER'])
  await page.goto('/mk/vendor/home')

  await expect(page.locator('.kpis')).toBeVisible()
  await expect(page.getByTestId('vendor-status')).toHaveCount(0)
})

test.describe('the administrator', () => {
  const item = (overrides) => ({
    id: 'v-1', name: 'Фото Ана', type: 'PHOTOGRAPHY', city: 'Скопје', completeness: 100, fields: FIELDS,
    values: { styles: 'репортажа' }, approvalStatus: 'SUBMITTED', contactPhone: '070123456', contactEmail: EMAIL,
    emailVerified: true, hasOwner: true, media: [{ id: 'm-1', kind: 'IMAGE', url: 'https://img.test/1.jpg', title: 'Свадба' }], ...overrides,
  })

  async function stubAdmin(page) {
    const calls = { queues: [], decisions: [], opened: [] }
    await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
    await page.route('https://img.test/**', (route) => route.abort())
    await page.route('**/v1/api/**', (route) => {
      const url = new URL(route.request().url())
      if (url.pathname.endsWith('/application/queue')) {
        const status = url.searchParams.get('status')
        calls.queues.push(status)
        return ok(route, ['SUBMITTED', 'APPROVED'].includes(status) ? [item({ approvalStatus: status })] : [])
      }
      if (url.pathname.endsWith('/drafts')) {
        return ok(route, calls.decisions.length ? [] : [{ vendorId: 'v-1', name: 'Фото Ана', version: 2, media: [],
          changes: [{ field: 'description', before: 'Старо', after: 'Ново' }, { field: 'faq', before: null, after: '[{"question":"Кога?","answer":"Веднаш"}]' }] }])
      }
      if (url.pathname.endsWith('/decisions')) return ok(route, [{ version: 1, decision: 'CHANGES_REQUESTED', decidedBy: 'Зоран', note: 'Краток опис', toFix: ['description'], decidedAt: '2026-12-30T10:00:00Z' }])
      if (url.pathname.endsWith('/decision')) { calls.decisions.push(route.request().postDataJSON()); return ok(route, item()) }
      if (url.pathname.endsWith('/admin/vendors/applications')) { calls.opened.push(route.request().postDataJSON()); return ok(route, item()) }
      if (url.pathname.endsWith('vendor-types')) return ok(route, [{ code: 'PHOTOGRAPHY', capabilities: [] }])
      if (url.pathname.endsWith('/vendors')) return json(route, [])
      return ok(route, null)
    })
    await signIn(page, { userId: USER, eventId: 'none', lang: 'mk', roles: ['ADMIN', 'USER'] })
    await page.goto('/mk/admin/vendor-queue')
    return calls
  }

  test('sees the photos and contact, and cannot refuse without a reason', async ({ page }) => {
    const calls = await stubAdmin(page)
    await expect(page.getByAltText('Свадба')).toBeAttached()
    await expect(page.getByText('070123456')).toBeVisible()
    await expect(page.getByText('Е-поштата е потврдена')).toBeVisible()

    await page.getByRole('button', { name: 'Одбиј' }).click()
    await expect(page.getByText('Напишете причина.')).toBeVisible()
    expect(calls.decisions).toHaveLength(0)

    await page.locator('.decision textarea').fill('Туѓи фотографии')
    await page.getByRole('button', { name: 'Одбиј' }).click()
    await expect.poll(() => calls.decisions).toEqual([{ decision: 'REJECTED', note: 'Туѓи фотографии' }])
  })

  test('the first request is on the first screen, and Back returns to the tab left (AD-11)', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 })
    const calls = await stubAdmin(page)
    await expect(page.locator('h1')).toHaveText('Одобрување добавувачи')
    await expect(page.getByRole('heading', { name: 'Фото Ана' })).toBeInViewport()
    await expect(page.getByRole('button', { name: 'Одобри', exact: true })).toBeInViewport()
    await page.screenshot({ path: 'test-results/shots/queue-1366.png' })

    await page.getByRole('button', { name: 'Одобрени' }).click()
    await expect(page).toHaveURL(/status=APPROVED/)
    await page.getByTestId('vendor-plans-link').click()
    await expect(page).not.toHaveURL(/vendor-queue/)
    await page.goBack()
    await expect(page.getByRole('button', { name: 'Одобрени' })).toHaveAttribute('aria-pressed', 'true')
    expect(calls.queues.at(-1)).toBe('APPROVED')

    await page.getByTestId('to-owner').click()
    await expect(page.getByTestId('owner-email')).toBeVisible()
    await page.getByTestId('to-new-vendor').click()
    await expect(page.locator('.open-form').getByLabel('Име на бизнисот')).toBeVisible()

    await page.setViewportSize({ width: 360, height: 768 })
    await page.goto('/mk/admin/vendor-queue')
    await expect(page.getByRole('heading', { name: 'Фото Ана' })).toBeInViewport()
    await page.screenshot({ path: 'test-results/shots/queue-360.png' })
  })

  test('marks what to put right, and reads what was decided before (VD-05)', async ({ page }) => {
    const calls = await stubAdmin(page)
    await page.getByTestId('decision-log').locator('summary').click()
    await expect(page.getByTestId('decision-log')).toContainText('верзија 1')
    await expect(page.getByTestId('decision-log')).toContainText('За поправка: Опис')
    await page.locator('.decision textarea').fill('Додајте слики')
    await page.getByRole('checkbox', { name: 'Фотографии' }).check()
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/vd05a.png`, fullPage: true })
    await page.getByRole('button', { name: 'Побарај измени' }).click()
    await expect.poll(() => calls.decisions).toEqual([{ decision: 'CHANGES_REQUESTED', note: 'Додајте слики', toFix: ['photos'] }])
  })

  test('reads changes to a public profile beside what it says now (VD-10)', async ({ page }) => {
    const calls = await stubAdmin(page)
    await page.getByRole('button', { name: 'Измени на објавени (1)' }).click()
    const change = page.getByTestId('vendor-change')
    await expect(change).toContainText('Старо')
    await expect(change).toContainText('Кога?')
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/vd10b.png` })
    await change.getByRole('button', { name: 'Побарај измени' }).click()
    await expect(change.getByRole('alert')).toBeVisible()
    await change.getByRole('button', { name: 'Објави ги измените' }).click()
    await expect(page.getByText('Нема измени што чекаат.')).toBeVisible()
    expect(calls.decisions).toEqual([{ version: 2, approve: true, note: null }])
  })

  test('suspends an approved vendor from its own tab', async ({ page }) => {
    const calls = await stubAdmin(page)
    await page.getByRole('button', { name: 'Одобрени' }).click()
    await page.locator('.decision textarea').fill('Поплаки')
    await page.getByRole('button', { name: 'Суспендирај' }).click()
    await expect.poll(() => calls.decisions).toEqual([{ decision: 'SUSPENDED', note: 'Поплаки' }])
    expect(calls.queues).toContain('APPROVED')
  })

  test('opens a vendor with its owner in one step', async ({ page }) => {
    const calls = await stubAdmin(page)
    await page.getByTestId('open-vendor').click()
    const form = page.locator('.open-form')
    await form.getByLabel('Име на бизнисот').fill('Бенд Месечина')
    await form.getByLabel('Категорија').selectOption('PHOTOGRAPHY')
    await form.getByLabel('Град').fill('Битола')
    await form.getByLabel(/^Е-пошта/).fill('bend@ivy.test')
    await form.getByLabel('Име', { exact: true }).fill('Иво')
    await form.getByLabel('Презиме').fill('Петров')
    await form.getByRole('button', { name: 'Создади добавувач' }).click()
    await expect(page.getByTestId('open-vendor-done')).toContainText('Бенд Месечина')
    expect(calls.opened).toEqual([{ name: 'Бенд Месечина', type: 'PHOTOGRAPHY', city: 'Битола', email: 'bend@ivy.test', firstName: 'Иво', lastName: 'Петров' }])
  })
})

for (const lang of ['mk', 'sq', 'en']) {
  test(`fits a phone, with every text translated (${lang})`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await stub(page, { vendor, status: 'CHANGES_REQUESTED', note: 'x' })

    const check = async () => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
      expect(await page.locator('body').innerText()).not.toMatch(/vendor(Join|Status|Type|Work)?\.[a-zA-Z]+/)
    }

    await page.goto(`/${lang}/auth/signup?type=vendor`)
    await expect(page.getByTestId('vendor-type')).toBeVisible()
    // Three options share one row; the longest word must not run into the next.
    const cut = await page.locator('.segment-title').evaluateAll((all) => all.some((el) => el.scrollWidth > el.parentElement.clientWidth))
    expect(cut).toBe(false)
    await check()

    await signedIn(page, ['VENDOR', 'USER'], lang)
    await page.goto(`/${lang}/vendor/application`)
    await expect(page.getByTestId('vendor-status')).toBeVisible()
    await check()
  })
}
