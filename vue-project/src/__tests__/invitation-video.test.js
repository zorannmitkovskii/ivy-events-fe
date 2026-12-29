import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { defineComponent, h } from 'vue'
import en from '@/i18n/locales/en.json'
import mk from '@/i18n/locales/mk.json'
import sq from '@/i18n/locales/sq.json'

/** TD-20 — the video's card, its closing picture, and the invitation playing itself. */

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('@/services/api', () => ({ api, default: {} }))

const InvitationVideoCard = (await import('@/components/dashboard/settings/InvitationVideoCard.vue')).default
const InvitationVideoEnd = (await import('@/components/invitations/video/InvitationVideoEnd.vue')).default
const { useInvitationVideo, VIDEO_PLAN } = await import('@/composables/invitation/useInvitationVideo.js')
const { isVideoVisit } = await import('@/utils/videoVisit.js')

const i18n = (locale) => createI18n({ legacy: false, locale, messages: { en, mk, sq } })
const URL_ = '/events/ev-1/video'
const FRESH = { available: true, published: true, supported: true, remaining: 3, limit: 3, current: null, ready: null }
const READY = { id: 'v1', music: 'air', stale: false, readyAt: '2027-02-10T10:00:00Z', expiresAt: '2027-03-12T10:00:00Z' }
const running = (more = {}) => ({ ...FRESH, current: { status: 'RUNNING', music: 'air', ahead: 0, night: false, ...more } })
let wrapper

afterEach(() => {
  wrapper?.unmount()
  vi.useRealTimers()
})

describe('the card', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()
    URL.createObjectURL = vi.fn(() => 'blob:1')
    URL.revokeObjectURL = vi.fn()
    HTMLAnchorElement.prototype.click = vi.fn()
  })

  const has = (id) => wrapper.find(`[data-testid="${id}"]`).exists()
  const text = (id) => wrapper.get(`[data-testid="${id}"]`).text()
  async function open(data, { locale = 'mk', song = '' } = {}) {
    api.get.mockResolvedValue({ success: true, data })
    wrapper = mount(InvitationVideoCard, { props: { eventId: 'ev-1', song }, global: { plugins: [i18n(locale)] } })
    await flushPromises()
  }

  it('is not there where no videos are made, nor when that could not be asked', async () => {
    await open({ ...FRESH, available: false })
    expect(has('invitation-video')).toBe(false)
    wrapper.unmount()
    api.get.mockRejectedValue(new Error('404'))
    wrapper = mount(InvitationVideoCard, { props: { eventId: 'ev-1' }, global: { plugins: [i18n('mk')] } })
    await flushPromises()
    expect(has('invitation-video')).toBe(false)
  })

  it('offers three songs or none, the invitation\'s own first when it may be used', async () => {
    await open(FRESH, { song: 'air' })
    const songs = wrapper.findAll('option').map((o) => o.element.value)
    expect(songs).toEqual(['canon-in-d', 'air', 'romance-anonimo', ''])
    expect(wrapper.get('select').element.value).toBe('air')
    wrapper.unmount()
    await open(FRESH, { song: 'evening' })
    expect(wrapper.get('select').element.value).toBe('canon-in-d')
  })

  it('asks for a video, waits for it, and shows it when it is there', async () => {
    await open(FRESH)
    await wrapper.get('select').setValue('')
    api.post.mockResolvedValue({ data: running({ status: 'QUEUED', ahead: 2 }) })
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(api.post).toHaveBeenCalledWith(URL_, { music: null })
    expect(text('video-progress')).toContain('Видеа пред вашето: 2')
    expect(has('video-make')).toBe(false)

    api.get.mockResolvedValue({ data: { ...FRESH, remaining: 2, ready: READY } })
    await vi.advanceTimersByTimeAsync(15000)
    expect(has('video-progress')).toBe(false)
    expect(has('video-ready')).toBe(true)
    expect(text('video-remaining')).toBe('Преостануваат видеа: 2')
    expect(wrapper.text()).toContain('12 март')

    // Nothing in progress: nobody is asked any more.
    const asked = api.get.mock.calls.length
    await vi.advanceTimersByTimeAsync(60000)
    expect(api.get.mock.calls.length).toBe(asked)
  })

  it('goes on asking when one answer is lost', async () => {
    await open(running())
    api.get.mockRejectedValueOnce(new Error('offline'))
    await vi.advanceTimersByTimeAsync(15000)
    expect(has('video-progress')).toBe(true)
    api.get.mockResolvedValue({ data: { ...FRESH, ready: READY } })
    await vi.advanceTimersByTimeAsync(15000)
    expect(has('video-ready')).toBe(true)
  })

  it('downloads the file once, for watching and for keeping', async () => {
    await open({ ...FRESH, remaining: 0, ready: READY })
    api.get.mockResolvedValue(new Blob(['x']))
    await wrapper.get('[data-testid="video-watch"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('video').attributes('src')).toBe('blob:1')
    const asked = api.get.mock.calls.length
    await wrapper.get('[data-testid="video-download"]').trigger('click')
    await flushPromises()
    expect(api.get.mock.calls.length).toBe(asked)
    expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledTimes(1)
    expect(has('video-make')).toBe(false)
    expect(text('video-remaining')).toBe(mk.invitationVideo.noneLeft)
  })

  it('says what stands in the way: stale, failed, night, an old design, a refusal', async () => {
    await open({ ...FRESH, ready: { ...READY, stale: true } })
    expect(text('video-stale')).toBe('Поканата е сменета. Направете ново видео.')
    wrapper.unmount()
    await open({ ...FRESH, current: { status: 'FAILED' } })
    expect(text('video-failed')).toBe(mk.invitationVideo.failed)
    api.post.mockRejectedValue(Object.assign(new Error('x'), { errorCode: 'BR_VIDEO_LIMIT_REACHED' }))
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(text('video-error')).toBe(mk.invitationVideo.errors.BR_VIDEO_LIMIT_REACHED)
    wrapper.unmount()
    await open(running({ status: 'QUEUED', night: true }))
    expect(text('video-progress')).toBe(mk.invitationVideo.night)
    wrapper.unmount()
    await open({ ...FRESH, supported: false })
    expect(has('video-unsupported')).toBe(true)
    expect(has('video-make')).toBe(false)
  })
})

describe('filming', () => {
  it('is only the invitation of an event, opened with video=1', () => {
    expect(isVideoVisit({ query: { video: '1', eventId: 'e' } })).toBe(true)
    for (const query of [{ eventId: 'e' }, { video: '1' }, { video: '1', eventId: 'e', edit: 'true' }, { video: '0', eventId: 'e' }]) {
      expect(isVideoVisit({ query }), JSON.stringify(query)).toBe(false)
    }
    expect(isVideoVisit(undefined)).toBe(false)
  })

  it('ends with the names, the address and who made it', async () => {
    for (const [locale, words] of [['mk', 'Отвори ја поканата'], ['sq', 'Hape ftesën'], ['en', 'Open the invitation']]) {
      wrapper = mount(InvitationVideoEnd, {
        props: { design: 'satin-bow', names: ['Љубица', 'Ѓорѓи'], address: 'ljubica-i-gjorgji.ivyevents.mk' },
        global: { plugins: [i18n(locale)] },
      })
      expect(wrapper.text()).toContain('Љубица')
      expect(wrapper.text()).toContain(words)
      expect(wrapper.text()).toContain('ljubica-i-gjorgji.ivyevents.mk')
      expect(wrapper.text()).toContain('IvyEvents.mk')
      wrapper.unmount()
    }
  })

  it('leaves out a link nobody could read off a video', () => {
    wrapper = mount(InvitationVideoEnd, {
      props: { design: 'satin-bow', names: ['Ева'], address: 'ivyevents.mk/mk/invitations/satin-bow?eventId=1' },
      global: { plugins: [i18n('mk')] },
    })
    expect(wrapper.text()).toBe('ЕваIvyEvents.mk')
  })

  describe('goes by the plan', () => {
    let now
    let frames
    let stage
    let page
    let video
    beforeEach(() => {
      now = 1000
      frames = []
      vi.spyOn(performance, 'now').mockImplementation(() => now)
      vi.stubGlobal('requestAnimationFrame', (fn) => frames.push(fn))
      vi.stubGlobal('cancelAnimationFrame', () => {})
      window.__ivyRecorder = { address: 'a.ivyevents.mk' }
      const part = { getClientRects: () => [1], getBoundingClientRect: () => ({ top: 1000, height: 400 }) }
      page = {
        innerHeight: 720, scrollY: 0, scrollTo: vi.fn(),
        document: { querySelector: (s) => (s === '[data-sec="program"]' ? part : null), scrollingElement: { scrollHeight: 5000 } },
      }
      let opened = 0
      stage = { begin: vi.fn(() => { opened = now + 3000 }), page: () => ({ contentWindow: page }), opened: () => (now >= opened ? opened : 0) }
    })
    afterEach(() => {
      delete window.__ivyRecorder
      vi.unstubAllGlobals()
      vi.restoreAllMocks()
    })
    function film({ staysUp = false } = {}) {
      wrapper = mount(defineComponent({ setup() {
        video = useInvitationVideo({ stage: () => stage, staysUp: () => staysUp })
        return () => h('i')
      } }))
    }
    function goTo(ms) {
      while (now < 1000 + ms) {
        now += 100
        frames.splice(0).forEach((fn) => fn())
      }
    }

    it('waits for the renderer, taps, looks down at the programme, ends', () => {
      film()
      expect(window.__ivyVideo.ready).toBe(false)
      video.onReady()
      expect(window.__ivyVideo).toMatchObject({ ready: true, length: VIDEO_PLAN.length })
      expect(frames).toEqual([])
      window.__ivyVideo.start()
      goTo(400)
      expect(stage.begin).not.toHaveBeenCalled()
      goTo(6700)
      expect(stage.begin).toHaveBeenCalledTimes(1)
      expect(page.scrollTo).not.toHaveBeenCalled()
      goTo(10900)
      // The programme in the middle: 1000 - (720 - 400) / 2.
      expect(page.scrollTo).toHaveBeenLastCalledWith({ top: 840, behavior: 'instant' })
      expect(video.ended.value).toBe(false)
      goTo(11100)
      expect(video.ended.value).toBe(true)
      expect(video.address).toBe('a.ivyevents.mk')
      wrapper.unmount()
      expect(window.__ivyVideo).toBeUndefined()
      wrapper = null
    })

    it('stays with a date that waits to be scratched off', () => {
      film({ staysUp: true })
      window.__ivyVideo.start()
      goTo(11100)
      expect(page.scrollTo).not.toHaveBeenCalled()
      expect(video.ended.value).toBe(true)
    })
  })
})
