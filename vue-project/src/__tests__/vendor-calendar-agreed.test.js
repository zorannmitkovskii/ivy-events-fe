import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises, RouterLinkStub } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import mk from '@/i18n/locales/mk.json'

/** A job from an accepted offer is not changed on the calendar (VS-15): the couple would keep reading the old one. */
const m = vi.hoisted(() => ({ rights: ['vendor:inquiries', 'vendor:calendar'], update: vi.fn() }))

vi.mock('@/services/vendorPortal.service', () => ({
  vendorPortalService: { listBookings: () => Promise.resolve([]), updateBooking: m.update, guestSummary: vi.fn(), createBooking: vi.fn() },
  vendorAvailabilityService: { calendar: () => Promise.resolve({ data: { blocks: [] } }) },
}))
vi.mock('@/composables/usePrivileges', () => ({ usePrivileges: () => ({ can: (right) => m.rights.includes(right) }) }))
vi.mock('@/components/ui/PageHeader.vue', () => ({ default: { template: '<header />' } }))
vi.mock('@/components/vendor/CalendarFeedLink.vue', () => ({ default: { template: '<div />' } }))
vi.mock('@/components/vendor/CalendarFile.vue', () => ({ default: { template: '<div />' } }))
vi.mock('@/components/vendor/VendorCalendarOverview.vue', () => ({ default: { template: '<div />' } }))
vi.mock('@/components/vendor/MonthCalendar.vue', () => ({
  default: {
    props: ['bookings'],
    emits: ['select', 'range-change'],
    data: () => ({ day: globalThis.__day }),
    template: '<button class="pick" @click="$emit(\'select\', new Date(2027, 5, 12), day)" />',
  },
}))

const Page = (await import('@/pages/vendorDashboard/VendorCalendarPage.vue')).default
const job = (over) => ({
  id: 'b1', title: 'Свадба', status: 'HELD', startsAt: '2027-06-12T16:00:00Z', endsAt: '2027-06-13T00:00:00Z',
  eventId: null, agreed: false, inquiryId: null, ...over,
})

async function open(booking) {
  globalThis.__day = [booking]
  const wrapper = mount(Page, {
    global: { plugins: [createI18n({ legacy: false, locale: 'mk', messages: { mk } })], stubs: { RouterLink: RouterLinkStub } },
  })
  await wrapper.find('.pick').trigger('click')
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  m.rights = ['vendor:inquiries', 'vendor:calendar']
  m.update.mockReset()
})

describe('a booking on the vendor calendar', () => {
  it('leads an agreed one to its inquiry and offers no buttons of its own', async () => {
    const wrapper = await open(job({ agreed: true, inquiryId: 'i9' }))
    const agreed = wrapper.find('[data-testid="agreed-booking"]')
    expect(agreed.findComponent(RouterLinkStub).props('to')).toEqual({ name: 'vendor.inbox', query: { inquiry: 'i9' } })
    expect(agreed.find('button').exists()).toBe(false)
  })

  it('does not link somebody who may not open inquiries', async () => {
    m.rights = ['vendor:calendar']
    const wrapper = await open(job({ agreed: true, inquiryId: 'i9' }))
    expect(wrapper.find('[data-testid="agreed-booking"]').text()).toContain('договорен')
    expect(wrapper.findComponent(RouterLinkStub).exists()).toBe(false)
  })

  it('still confirms a date the vendor typed in', async () => {
    const wrapper = await open(job())
    expect(wrapper.find('[data-testid="agreed-booking"]').exists()).toBe(false)
    await wrapper.find('.booking-actions button').trigger('click')
    expect(m.update).toHaveBeenCalledWith('b1', expect.objectContaining({ status: 'CONFIRMED' }))
  })
})
