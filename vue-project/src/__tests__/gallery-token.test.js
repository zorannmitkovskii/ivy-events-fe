import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createRouter, createMemoryHistory } from 'vue-router'
import en from '@/i18n/locales/en.json'
import mk from '@/i18n/locales/mk.json'
import sq from '@/i18n/locales/sq.json'

/**
 * IVA-4.4 — the gallery link's token (TD-10 §7).
 *
 * Every /public/media call carries it: a guest's from the page address, the
 * couple's from GET /events/{id}/gallery-link. A server without the endpoint
 * (404) and an older event (no token) send nothing extra. The four refusals
 * have their own texts in three languages.
 */

const publicApi = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
const authed = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), del: vi.fn() }))
const rawAxios = vi.hoisted(() => ({ post: vi.fn() }))
const confirm = vi.hoisted(() => ({ confirmDialog: vi.fn(async () => true) }))

vi.mock('@/services/auth.service', () => ({ hasRole: () => false }))
vi.mock('@/services/backendApi', () => ({ default: publicApi }))
vi.mock('@/services/api', () => ({ api: authed, default: {} }))
vi.mock('axios', () => ({ default: rawAxios }))
vi.mock('@/services/baseUrl', () => ({ baseUrl: 'http://api.test' }))
vi.mock('@/composables/useConfirm', () => confirm)
vi.mock('@/utils/retry', () => ({
  withRetry: (fn) => fn(),
  runInBackgroundWithRetry: (fn, { onSuccess, onError } = {}) => fn().then(onSuccess, onError),
}))
vi.mock('@/services/events.service', () => ({
  eventsService: {
    getById: vi.fn(async () => ({
      id: 'ev-1', status: 'ACTIVE', categoryType: 'WEDDINGS',
      invitation: { invitationUrl: 'http://app/mk/invitations/x?eventId=ev-1', galleryUrl: 'http://app/mk/gallery?eventId=ev-1&t=OLDTOKEN0001' },
    })),
  },
}))
vi.mock('@/services/eventAddress.service', () => ({
  eventAddressService: { get: vi.fn(async () => null) },
  invitationLinkFor: (_a, url) => url,
}))
vi.mock('@/store/onboarding.store', () => ({
  onboardingStore: { eventId: 'ev-1', eventStatus: 'ACTIVE', selectedCategory: 'WEDDINGS' },
  setSelectedCategory: vi.fn(),
}))
vi.mock('@/services/contributions.service', () => ({
  contributionsService: {
    publicSettings: vi.fn(async () => ({ data: { showGalleryPhotos: true } })),
    wall: vi.fn(async () => ({ data: [] })),
  },
}))
const qr = vi.hoisted(() => ({ toDataURL: vi.fn(async (text) => `data:qr,${text}`), toCanvas: vi.fn(async () => {}) }))
vi.mock('qrcode', () => ({ ...qr, default: qr }))

const { ApiError } = await import('@/services/apiError')
const { mediaService } = await import('@/services/media.service')
const { galleryLinkService, withGalleryToken, tokenFromLocation } = await import('@/services/galleryLink.service')
const { galleryErrorMessage } = await import('@/utils/galleryErrors')
const i18nGlobal = (await import('@/i18n')).default
const GalleryUpload = (await import('@/pages/GalleryUpload.vue')).default
const LiveWallPage = (await import('@/pages/LiveWallPage.vue')).default
const InvitationLinksPage = (await import('@/pages/dashboard/InvitationLinksPage.vue')).default

const TOKEN = 'AbCdEfGhIjKlMnOpQrStUv'
const HEADER = { 'X-Gallery-Token': TOKEN }
const makeI18n = (locale = 'en') => createI18n({ legacy: false, locale, messages: { en, mk, sq } })
const at = (w, id) => w.find(`[data-testid="${id}"]`)
const refused = (errorCode, status, validationErrors) => new ApiError({ status, errorCode, message: 'x', validationErrors })

function signIn() {
  const payload = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }))
  localStorage.setItem('access_token', `h.${payload}.s`)
}

async function mountAt(component, path, locale = 'en') {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/:lang/:rest(.*)*', component },
      ...['dashboard.guests', 'dashboard.announcements'].map((name) => ({ path: `/:lang/${name}`, name, component: { template: '<i/>' } })),
    ],
  })
  await router.push(path)
  await router.isReady()
  const w = mount(component, {
    global: { plugins: [makeI18n(locale), router], stubs: { ShareApps: true, PageHeader: true } },
  })
  await flushPromises()
  return w
}

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  galleryLinkService.reset()
  window.history.replaceState({}, '', '/')
  i18nGlobal.global.locale.value = 'mk'
  publicApi.get.mockResolvedValue({ data: { content: [], totalElements: 0, last: true } })
  publicApi.post.mockResolvedValue({ data: new Blob(['zip']) })
  rawAxios.post.mockResolvedValue({ data: {} })
  authed.get.mockResolvedValue({ data: { galleryUrl: `http://app/mk/gallery?eventId=ev-1&t=${TOKEN}`, token: TOKEN, legacy: false } })
})

describe('the media service sends the token', () => {
  it('a token given by the caller goes in the header of every call, with the language', async () => {
    await mediaService.list('ev-1', { page: 2, size: 10, token: TOKEN })
    await mediaService.upload([new File(['a'], 'a.jpg')], 'ev-1', { token: TOKEN })
    await mediaService.downloadAll('ev-1', { token: TOKEN })
    await mediaService.downloadSelected(['f-1'], 'ev-1', { token: TOKEN })

    expect(publicApi.get).toHaveBeenCalledWith('/public/media',
      { params: { eventId: 'ev-1', lang: 'mk', page: 2, size: 10 }, headers: HEADER })
    expect(rawAxios.post.mock.calls[0][0]).toBe('http://api.test/public/media/upload')
    expect(rawAxios.post.mock.calls[0][2].headers).toMatchObject(HEADER)
    expect(rawAxios.post.mock.calls[0][2].params).toEqual({ eventId: 'ev-1', lang: 'mk' })
    expect(publicApi.get).toHaveBeenCalledWith('/public/media/download/all',
      { params: { eventId: 'ev-1', lang: 'mk' }, headers: HEADER, responseType: 'blob' })
    expect(publicApi.post).toHaveBeenCalledWith('/public/media/download/selected', ['f-1'],
      { params: { eventId: 'ev-1', lang: 'mk' }, headers: HEADER, responseType: 'blob' })
    expect(authed.get).not.toHaveBeenCalled()
  })

  it('the single-photo link carries it as t, because a link cannot send a header', () => {
    expect(mediaService.downloadOneUrl('f 1', 'ev-1', TOKEN))
      .toBe(`http://api.test/public/media/download/f%201?eventId=ev-1&t=${TOKEN}`)
    expect(mediaService.downloadOneUrl('f1', 'ev-1')).toBe('http://api.test/public/media/download/f1?eventId=ev-1')
  })

  it('a signed-in couple gets it from the gallery-link endpoint, asked once', async () => {
    signIn()

    await mediaService.list('ev-1')
    await mediaService.downloadAll('ev-1')

    expect(authed.get).toHaveBeenCalledTimes(1)
    expect(authed.get).toHaveBeenCalledWith('/events/ev-1/gallery-link')
    expect(publicApi.get.mock.calls[0][1].headers).toEqual(HEADER)
    expect(publicApi.get.mock.calls[1][1].headers).toEqual(HEADER)
    expect(mediaService.downloadOneUrl('f1', 'ev-1')).toContain(`&t=${TOKEN}`)
  })

  it.each([
    ['a server without the endpoint (404)', async () => { throw refused('NF_OBJECT_NOT_FOUND', 404) }],
    ['an older event with no token', async () => ({ data: { galleryUrl: 'http://app/mk/gallery?eventId=ev-1', token: null, legacy: true } })],
    ['an event that is not theirs (403)', async () => { throw refused('AUTHZ_ACCESS_DENIED', 403) }],
  ])('%s: the call goes out as before, without a token', async (_name, answer) => {
    signIn()
    authed.get.mockImplementation(answer)

    await mediaService.list('ev-1')

    expect(publicApi.get).toHaveBeenCalledWith('/public/media',
      { params: { eventId: 'ev-1', lang: 'mk', page: 0, size: 30 }, headers: {} })
  })

  it('a visitor who is not signed in asks nobody and sends no token', async () => {
    await mediaService.list('ev-1')

    expect(authed.get).not.toHaveBeenCalled()
    expect(publicApi.get.mock.calls[0][1].headers).toEqual({})
  })

  it('the token in the page address is used, only for the event that address names', async () => {
    window.history.replaceState({}, '', `/mk/gallery?eventId=ev-1&t=${TOKEN}`)

    expect(tokenFromLocation('ev-1')).toBe(TOKEN)
    expect(tokenFromLocation('ev-2')).toBe('')
    await mediaService.list('ev-1')
    expect(publicApi.get.mock.calls[0][1].headers).toEqual(HEADER)
  })

  it('a link renewed meanwhile: the couple\'s screen asks for the new token and repeats once', async () => {
    signIn()
    await mediaService.list('ev-1')
    authed.get.mockResolvedValue({ data: { galleryUrl: 'u', token: 'NEWTOKEN00000000000001', legacy: false } })
    publicApi.get.mockRejectedValueOnce(refused('GALLERY_LINK_INVALID', 403))

    await mediaService.list('ev-1')

    expect(authed.get).toHaveBeenCalledTimes(2)
    expect(publicApi.get.mock.calls.at(-1)[1].headers).toEqual({ 'X-Gallery-Token': 'NEWTOKEN00000000000001' })
  })

  it('a refused ZIP, which arrives as a Blob, is read as the error it is', async () => {
    const body = { success: false, message: 'm', data: { status: 429, errorCode: 'GALLERY_ZIP_BUSY', detail: 'busy' } }
    publicApi.get.mockRejectedValue({ response: { status: 429, data: new Blob([JSON.stringify(body)]) } })

    const error = await mediaService.downloadAll('ev-1', { token: TOKEN }).catch((e) => e)

    expect(error.errorCode).toBe('GALLERY_ZIP_BUSY')
    expect(galleryErrorMessage(error)).toBe(mk.galleryAccess.zipBusy)
  })

  it('replaces an old t when a token is added to an address', () => {
    expect(withGalleryToken('http://a/mk/gallery?eventId=1&t=old', 'new')).toBe('http://a/mk/gallery?eventId=1&t=new')
    expect(withGalleryToken('http://a/mk/gallery?eventId=1', '')).toBe('http://a/mk/gallery?eventId=1')
  })
})

describe('the four refusals have their own words', () => {
  for (const [locale, messages] of Object.entries({ mk, en, sq })) {
    it(`${locale}: link, rate limit, busy ZIP, ZIP too large`, () => {
      i18nGlobal.global.locale.value = locale
      const text = messages.galleryAccess

      expect(galleryErrorMessage(refused('GALLERY_LINK_INVALID', 403))).toBe(text.linkInvalid)
      expect(galleryErrorMessage(refused('GALLERY_LINK_INVALID', 403), { host: true })).toBe(text.linkInvalidHost)
      expect(galleryErrorMessage(refused('RATE_LIMITED', 429))).toBe(text.rateLimited)
      expect(galleryErrorMessage(refused('GALLERY_ZIP_BUSY', 429))).toBe(text.zipBusy)
      expect(galleryErrorMessage(refused('BR_GALLERY_ZIP_TOO_LARGE', 422))).toBe(text.zipTooLarge)
      const sized = galleryErrorMessage(refused('BR_GALLERY_ZIP_TOO_LARGE', 422,
        { maxBytes: '10737418240', requestedBytes: '16106127360' }))
      expect(sized).toContain('10.0 GB')
      expect(sized).toContain('15.0 GB')
    })
  }
})

describe('the guest gallery page', () => {
  it('sends the token from its address with the list and the upload', async () => {
    const w = await mountAt(GalleryUpload, `/en/gallery?eventId=ev-1&t=${TOKEN}`)

    expect(publicApi.get.mock.calls[0][1].headers).toEqual(HEADER)
    expect(at(w, 'gallery-link-invalid').exists()).toBe(false)

    const input = w.find('input[type="file"]')
    Object.defineProperty(input.element, 'files', { value: [new File(['a'], 'a.jpg', { type: 'image/jpeg' })] })
    await input.trigger('change')
    await w.find('.upload-btn').trigger('click')
    await flushPromises()

    expect(rawAxios.post.mock.calls[0][2].headers).toMatchObject(HEADER)
    expect(w.find('.success-msg').exists()).toBe(true)
  })

  it('says the link is not valid, in place of an upload that cannot work', async () => {
    publicApi.get.mockRejectedValue(refused('GALLERY_LINK_INVALID', 403))

    const w = await mountAt(GalleryUpload, '/mk/gallery?eventId=ev-1&t=stale-token-0001', 'mk')

    expect(at(w, 'gallery-link-invalid').text()).toContain(mk.galleryAccess.linkInvalidTitle)
    expect(at(w, 'gallery-link-invalid').text()).toContain(mk.galleryAccess.linkInvalid)
    expect(w.find('.dropzone').exists()).toBe(false)
  })

  it('a rate-limited upload says to wait', async () => {
    const w = await mountAt(GalleryUpload, `/en/gallery?eventId=ev-1&t=${TOKEN}`)
    rawAxios.post.mockRejectedValue({
      response: { status: 429, data: { success: false, message: 'Too many', data: { status: 429, errorCode: 'RATE_LIMITED', detail: 'Too many' } } },
    })
    i18nGlobal.global.locale.value = 'en'

    const input = w.find('input[type="file"]')
    Object.defineProperty(input.element, 'files', { value: [new File(['a'], 'a.jpg', { type: 'image/jpeg' })] })
    await input.trigger('change')
    await w.find('.upload-btn').trigger('click')
    await flushPromises()

    expect(at(w, 'gallery-upload-error').text()).toBe(en.galleryAccess.rateLimited)
  })
})

describe('the live wall', () => {
  it('puts the token it was opened with into the gallery QR', async () => {
    await mountAt(LiveWallPage, `/sq/wall?event=ev-1&t=${TOKEN}`)

    expect(qr.toDataURL.mock.calls[0][0]).toBe(`${window.location.origin}/sq/gallery?eventId=ev-1&t=${TOKEN}`)
  })

  it('opened without one by the signed-in couple, asks for it', async () => {
    signIn()

    await mountAt(LiveWallPage, '/mk/wall?event=ev-1')

    expect(authed.get).toHaveBeenCalledWith('/events/ev-1/gallery-link')
    expect(qr.toDataURL.mock.calls[0][0]).toBe(`${window.location.origin}/mk/gallery?eventId=ev-1&t=${TOKEN}`)
  })

  it('with no token anywhere keeps the plain link (older events)', async () => {
    await mountAt(LiveWallPage, '/mk/wall?event=ev-1')

    expect(qr.toDataURL.mock.calls[0][0]).toBe(`${window.location.origin}/mk/gallery?eventId=ev-1`)
  })
})

describe('the links page: renew the gallery link', () => {
  it('shows the link with the token and renews it after a confirmation that names the cost', async () => {
    const w = await mountAt(InvitationLinksPage, '/mk/dashboard/events/invitation-links', 'mk')
    expect(w.text()).toContain(`t=${TOKEN}`)

    authed.post.mockResolvedValue({ data: { galleryUrl: 'http://app/mk/gallery?eventId=ev-1&t=RENEWED000000000000001', token: 'RENEWED000000000000001', legacy: false } })
    await at(w, 'gallery-renew-button').trigger('click')
    await flushPromises()

    expect(confirm.confirmDialog).toHaveBeenCalledWith(mk.galleryAccess.renewConfirm, expect.objectContaining({ danger: true }))
    expect(mk.galleryAccess.renewConfirm).toMatch(/QR/)
    expect(authed.post).toHaveBeenCalledWith('/events/ev-1/gallery-link/renew')
    expect(w.text()).toContain('t=RENEWED000000000000001')
    expect(w.text()).not.toContain(`t=${TOKEN}`)
    expect(at(w, 'gallery-renew-result').text()).toBe(mk.galleryAccess.renewed)
    expect(galleryLinkService.cachedToken('ev-1')).toBe('RENEWED000000000000001')
  })

  it('does nothing when the couple says no', async () => {
    confirm.confirmDialog.mockResolvedValueOnce(false)
    const w = await mountAt(InvitationLinksPage, '/en/dashboard/events/invitation-links')

    await at(w, 'gallery-renew-button').trigger('click')
    await flushPromises()

    expect(authed.post).not.toHaveBeenCalled()
  })

  it('an older event is told its link works without a code', async () => {
    authed.get.mockResolvedValue({ data: { galleryUrl: 'http://app/mk/gallery?eventId=ev-1', token: null, legacy: true } })

    const w = await mountAt(InvitationLinksPage, '/en/dashboard/events/invitation-links')

    expect(at(w, 'gallery-legacy-note').text()).toBe(en.galleryAccess.legacyNote)
  })

  it('a server without the endpoint shows the event\'s own link and no renew button', async () => {
    authed.get.mockRejectedValue(refused('NF_OBJECT_NOT_FOUND', 404))

    const w = await mountAt(InvitationLinksPage, '/en/dashboard/events/invitation-links')

    expect(w.text()).toContain('t=OLDTOKEN0001')
    expect(at(w, 'gallery-renew').exists()).toBe(false)
  })
})
