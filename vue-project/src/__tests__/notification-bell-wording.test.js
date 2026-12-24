import { describe, it, expect, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import mk from '@/i18n/locales/mk.json'
import en from '@/i18n/locales/en.json'
import sq from '@/i18n/locales/sq.json'

/**
 * The organizer's bell (production, 20.12): a guest the host had just added
 * as pending read "has declined the invitation", in English.
 */

const items = [
  { id: '1', type: 'RSVP_RESPONSE', guestName: 'Ана', inviteStatus: 'CONFIRMED', message: 'Ана has confirmed the invitation', isRead: true },
  { id: '2', type: 'RSVP_RESPONSE', guestName: 'Борис', inviteStatus: 'PENDING', message: 'Борис has declined the invitation', isRead: true },
  { id: '3', type: 'RSVP_RESPONSE', guestName: 'Вера', inviteStatus: 'DECLINED', message: 'Вера has declined the invitation', isRead: true },
  { id: '4', type: 'RSVP_POSSIBLE_DUPLICATE', guestName: 'Горан', inviteStatus: 'CONFIRMED', message: 'Горан has already replied', isRead: true },
]

vi.mock('@/services/notifications.service', () => ({
  notificationsService: {
    // No paged endpoint, as on a server before IVA-12: the bell falls back to the whole list.
    page: vi.fn(async () => undefined),
    list: vi.fn(async () => items),
    getUnreadCount: vi.fn(async () => ({ count: 0 })),
    markAsRead: vi.fn(async () => ({})),
    markAllAsRead: vi.fn(async () => ({})),
  },
}))

const { onboardingStore } = await import('@/store/onboarding.store')
const NotificationBell = (await import('@/components/dashboard/shell/NotificationBell.vue')).default

describe('the notification bell', () => {
  it('words each reply in the reader\'s language, and pending is never "declined"', async () => {
    onboardingStore.eventId = 'ev-1'
    const i18n = createI18n({ legacy: false, locale: 'mk', messages: { mk } })
    const wrapper = mount(NotificationBell, { global: { plugins: [i18n] } })

    await wrapper.find('button.icon-btn').trigger('click')
    await flushPromises()

    const lines = wrapper.findAll('[data-testid="notification-text"]').map((p) => p.text())
    expect(lines.slice(0, 3)).toEqual(['Ана ја прифати поканата', 'Борис одговори на поканата', 'Вера ја одби поканата'])
    wrapper.unmount()
  })

  it.each([['mk', mk], ['en', en], ['sq', sq]])('warns about a possible duplicate in %s (IVY-1605)', async (locale, messages) => {
    onboardingStore.eventId = 'ev-1'
    const i18n = createI18n({ legacy: false, locale, messages: { [locale]: messages } })
    const wrapper = mount(NotificationBell, { global: { plugins: [i18n] } })

    await wrapper.find('button.icon-btn').trigger('click')
    await flushPromises()

    const line = wrapper.findAll('[data-testid="notification-text"]')[3].text()
    expect(line).toBe(messages.notifications.rsvp.possibleDuplicate.replace('{name}', 'Горан'))
    // A yes that was not applied must not look like a plain yes.
    expect(wrapper.findAll('.ok-dot')[3].classes()).toContain('warn-dot')
    expect(wrapper.findAll('.ok-dot')[0].classes()).not.toContain('warn-dot')
    wrapper.unmount()
  })
})
