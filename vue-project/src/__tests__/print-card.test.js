import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createRouter, createMemoryHistory } from 'vue-router'
import en from '@/i18n/locales/en.json'
import mk from '@/i18n/locales/mk.json'
import sq from '@/i18n/locales/sq.json'

/** TD-17 — the QR card: picked, seen, downloaded; only with a gallery package. */

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
const confirm = vi.hoisted(() => ({ confirmDialog: vi.fn(async () => true) }))
const analytics = vi.hoisted(() => ({ trackClick: vi.fn() }))
vi.mock('@/services/api', () => ({ api, default: {} }))
vi.mock('@/composables/useConfirm', () => confirm)
vi.mock('@/composables/useSiteAnalytics', () => analytics)
vi.mock('qrcode', () => ({ toCanvas: vi.fn(async () => {}), default: {} }))
vi.mock('@/services/events.service', () => ({
  eventsService: { getById: vi.fn(async () => ({ id: 'ev-1', status: 'ACTIVE', categoryType: 'WEDDINGS', galleryUrl: 'http://app/mk/gallery?eventId=ev-1' })) },
}))
vi.mock('@/services/eventAddress.service', () => ({
  eventAddressService: { get: vi.fn(async () => null) }, invitationLinkFor: (_a, url) => url,
}))
vi.mock('@/services/galleryLink.service', () => ({ galleryLinkService: { get: vi.fn(async () => null) } }))
vi.mock('@/store/onboarding.store', () => ({
  onboardingStore: { eventId: 'ev-1', eventStatus: 'ACTIVE', selectedCategory: 'WEDDINGS' }, setSelectedCategory: vi.fn(),
}))

const PrintCardDialog = (await import('@/components/dashboard/settings/PrintCardDialog.vue')).default
const InvitationLinksPage = (await import('@/pages/dashboard/InvitationLinksPage.vue')).default

const i18n = (locale) => createI18n({ legacy: false, locale, messages: { en, mk, sq } })
const PDF = '/events/ev-1/print-card'
const PREVIEW = `${PDF}/preview`
const $ = (selector) => document.body.querySelector(selector)
const byId = (id) => $(`[data-testid="${id}"]`)
let wrapper

function open(props = {}, locale = 'mk') {
  wrapper = mount(PrintCardDialog, {
    attachTo: document.body, props: { eventId: 'ev-1', kind: 'GALLERY', ...props }, global: { plugins: [i18n(locale)] },
  })
  return flushPromises()
}

async function pick(value) {
  const input = $(`input[type="radio"][value="${value}"]`)
  input.checked = true
  input.dispatchEvent(new Event('change'))
  await flushPromises()
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers()
  let n = 0
  URL.createObjectURL = vi.fn(() => `blob:${++n}`)
  URL.revokeObjectURL = vi.fn()
  HTMLAnchorElement.prototype.click = vi.fn()
  api.post.mockResolvedValue(new Blob(['x']))
})
afterEach(() => {
  wrapper?.unmount()
  vi.useRealTimers()
})

describe('the dialog', () => {
  it('opens with a preview in the screen language and empty texts, for the server to fill', async () => {
    await open({}, 'sq')

    expect(api.post).toHaveBeenCalledTimes(1)
    expect(api.post).toHaveBeenCalledWith(PREVIEW,
      { kind: 'GALLERY', style: 'LIGHT', size: 'A6X4', lang: 'sq', title: '', line: '' },
      expect.objectContaining({ responseType: 'blob' }))
    expect(byId('print-card-preview').getAttribute('src')).toBe('blob:1')
    expect(byId('print-card-title').placeholder).toBe('Skano dhe ngarko foto')
  })

  it('draws again half a second after the last change, not on each one', async () => {
    await open()
    await pick('DARK')
    vi.advanceTimersByTime(300)
    await pick('A4')
    vi.advanceTimersByTime(499)
    expect(api.post).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(1)
    await flushPromises()

    expect(api.post).toHaveBeenCalledTimes(2)
    expect(api.post.mock.calls[1][1]).toMatchObject({ style: 'DARK', size: 'A4' })
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:1')
  })

  it('drops an answer that came after a newer choice', async () => {
    let late
    api.post.mockImplementationOnce(() => new Promise((resolve) => { late = resolve }))
    await open()
    await pick('FLORAL')
    vi.advanceTimersByTime(500)
    await flushPromises()
    expect(api.post.mock.calls[0][2].signal.aborted).toBe(true)
    late(new Blob(['old']))
    await flushPromises()

    expect(URL.createObjectURL).toHaveBeenCalledTimes(1)
    expect(byId('print-card-preview').getAttribute('src')).toBe('blob:1')
  })

  it('downloads what is picked and records the kind, look and size, never a name', async () => {
    await open({ kind: 'TABLE_LOOKUP' })
    byId('print-card-title').value = '  Ана и Марко  '
    byId('print-card-title').dispatchEvent(new Event('input'))
    await pick('A5_TENT')
    $('form').dispatchEvent(new Event('submit'))
    await flushPromises()

    expect(api.post).toHaveBeenLastCalledWith(PDF,
      { kind: 'TABLE_LOOKUP', style: 'LIGHT', size: 'A5_TENT', lang: 'mk', title: 'Ана и Марко', line: '' }, { responseType: 'blob' })
    expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledTimes(1)
    expect(analytics.trackClick).toHaveBeenCalledWith('print_card_downloaded:TABLE_LOOKUP:LIGHT:A5_TENT')
  })

  it.each([[403, 'refused'], [429, 'tooMany'], [500, 'failed']])('a %i says why and can be tried again', async (status, key) => {
    api.post.mockRejectedValueOnce({ response: { status } })
    await open()
    expect(byId('print-card-preview-error').textContent).toContain(mk.printCard.errors[key])

    $('.pcd-retry').click()
    await flushPromises()
    expect(byId('print-card-preview-error')).toBeNull()
    expect(byId('print-card-preview')).not.toBeNull()
  })

  it('Escape closes it, wherever the focus went', async () => {
    await open()
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(wrapper.emitted('close')).toHaveLength(1)
  })
})

describe('the links page', () => {
  async function page(packages) {
    api.get.mockImplementation(async () => {
      if (packages instanceof Error) throw packages
      return { data: { packages, hasGallery: packages.includes('INV_PRO') } }
    })
    const router = createRouter({ history: createMemoryHistory(), routes: [
      { path: '/:lang/links', component: InvitationLinksPage },
      { path: '/:lang/packages', name: 'dashboard.packages', component: { template: '<i/>' } },
      { path: '/:lang/guests', name: 'dashboard.guests', component: { template: '<i/>' } },
      { path: '/:lang/announcements', name: 'dashboard.announcements', component: { template: '<i/>' } },
    ] })
    await router.push('/mk/links')
    wrapper = mount(InvitationLinksPage, { attachTo: document.body, global: { plugins: [i18n('mk'), router], stubs: { ShareApps: true, PageHeader: true } } })
    await flushPromises()
    return router
  }

  it.each([['print-card-gallery', 'GALLERY'], ['print-card-table', 'TABLE_LOOKUP']])('%s opens its card', async (button, kind) => {
    await page(['INV_PRO'])
    byId(button).click()
    await flushPromises()
    expect(byId('print-card-dialog')).not.toBeNull()
    expect(api.post.mock.calls[0][1].kind).toBe(kind)
  })

  it('without a gallery package leads to the packages', async () => {
    const router = await page(['INV_BASIC'])
    byId('print-card-gallery').click()
    await flushPromises()
    expect(confirm.confirmDialog).toHaveBeenCalledWith(mk.printCard.needsGallery, { confirmLabel: mk.printCard.seePackages })
    expect(router.currentRoute.value.path).toBe('/mk/packages')
    expect(byId('print-card-dialog')).toBeNull()
  })

  it('when the packages cannot be read, the server decides', async () => {
    await page(new Error('offline'))
    byId('print-card-gallery').click()
    await flushPromises()
    expect(byId('print-card-dialog')).not.toBeNull()
  })
})
