import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import CalendarFeedLink from '@/components/vendor/CalendarFeedLink.vue'
import en from '@/i18n/locales/en.json'

/** The vendor's secret calendar link (IVY-1604): shown, copied, rotated. */

const service = vi.hoisted(() => ({
  feedLink: vi.fn(),
  rotateFeedLink: vi.fn(),
}))

vi.mock('@/services/vendorPortal.service', () => ({ vendorAvailabilityService: service }))
const confirmMock = vi.hoisted(() => vi.fn())
vi.mock('@/composables/useConfirm', () => ({ confirmDialog: confirmMock }))
vi.mock('@/services/baseUrl', () => ({ baseUrl: 'https://api.test' }))

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en } })

function mountLink() {
  return mount(CalendarFeedLink, { global: { plugins: [i18n] } })
}

describe('CalendarFeedLink', () => {
  beforeEach(() => {
    service.feedLink.mockResolvedValue({ data: { path: '/v1/api/public/calendars/vendor/abc.ics' } })
    service.rotateFeedLink.mockResolvedValue({ data: { path: '/v1/api/public/calendars/vendor/xyz.ics' } })
  })

  afterEach(() => vi.restoreAllMocks())

  it('shows the full link to subscribe to', async () => {
    const wrapper = mountLink()
    await flushPromises()

    expect(wrapper.find('input').element.value).toBe('https://api.test/v1/api/public/calendars/vendor/abc.ics')
  })

  it('makes a new link only after the vendor confirms', async () => {
    confirmMock.mockReset().mockResolvedValueOnce(false).mockResolvedValueOnce(true)
    const wrapper = mountLink()
    await flushPromises()

    await wrapper.find('.rotate-btn').trigger('click')
    await flushPromises()
    expect(service.rotateFeedLink).not.toHaveBeenCalled()

    await wrapper.find('.rotate-btn').trigger('click')
    await flushPromises()
    expect(confirmMock).toHaveBeenCalledTimes(2)
    expect(wrapper.find('input').element.value).toBe('https://api.test/v1/api/public/calendars/vendor/xyz.ics')
  })

  it('keeps the link on screen when making a new one fails', async () => {
    confirmMock.mockReset().mockResolvedValue(true)
    service.rotateFeedLink.mockRejectedValueOnce(new Error('500'))
    const wrapper = mountLink()
    await flushPromises()
    await wrapper.find('.rotate-btn').trigger('click')
    await flushPromises()

    expect(wrapper.find('[role="alert"]').text()).toBe(en.vendorPortal.feed.rotateFailed)
    expect(wrapper.find('input').element.value).toContain('abc.ics')
  })

  it('says so when the link cannot be loaded', async () => {
    service.feedLink.mockRejectedValueOnce(new Error('Request failed with status code 500'))
    const wrapper = mountLink()
    await flushPromises()

    expect(wrapper.find('[role="alert"]').text()).toBe(en.vendorPortal.feed.loadFailed)
    expect(wrapper.text()).not.toContain('status code')
  })
})
