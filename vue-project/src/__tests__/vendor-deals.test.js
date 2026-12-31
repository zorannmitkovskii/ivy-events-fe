import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import i18n from '@/i18n'
import mk from '@/i18n/locales/mk.json'
import { ApiError } from '@/services/apiError'

const m = vi.hoisted(() => ({
  quotes: { preview: vi.fn(), create: vi.fn(), revise: vi.fn(), history: vi.fn(), compare: vi.fn(), accept: vi.fn(), decline: vi.fn() },
  bookings: { deals: vi.fn(), forInquiry: vi.fn(), confirmAsVendor: vi.fn(), cancel: vi.fn(), schedule: vi.fn(), buildSchedule: vi.fn(), recordPayment: vi.fn() },
  transfer: { preview: vi.fn(), transfer: vi.fn() },
  agency: vi.fn(),
  confirm: vi.fn(),
  push: vi.fn(),
  roles: [],
}))
vi.mock('@/services/quotes.service', () => ({ quotesService: m.quotes }))
vi.mock('@/services/bookings.service', () => ({ bookingsService: m.bookings }))
const publicHas = vi.hoisted(() => ({ vendors: true }))
vi.mock('@/composables/usePublicContent', () => ({ usePublicContent: () => ({ has: publicHas, load: vi.fn() }) }))
vi.mock('@/services/eventTransfer.service', () => ({ eventTransferService: m.transfer }))
vi.mock('@/services/agencyInvite.service', () => ({ agencyInviteService: { eventAgency: m.agency } }))
vi.mock('@/services/auth.service', () => ({ hasRole: (r) => m.roles.includes(r) }))
vi.mock('@/services/eventSelection.service', () => ({ clearSelectedEvent: vi.fn() }))
vi.mock('@/composables/useConfirm', () => ({ confirmDialog: m.confirm }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: m.push }), useRoute: () => ({ params: { lang: 'mk' } }) }))

const { onboardingStore } = await import('@/store/onboarding.store')
const QuoteComparisonPage = (await import('@/pages/dashboard/QuoteComparisonPage.vue')).default
const VendorQuotePanel = (await import('@/components/deals/VendorQuotePanel.vue')).default
const EventTransferCard = (await import('@/components/deals/EventTransferCard.vue')).default

const ok = (data) => ({ success: true, data })
const booking = (extra) => ({ id: 'b-1', title: 'Пакет', startsAt: '2027-06-12T16:00:00Z', stage: 'DEPOSIT_REQUIRED', vendorConfirmedAt: null, ...extra })
const deal = (id, extra) => ({ inquiryId: id, eventId: 'e-1', vendorName: 'Студио Светлина', inquiryStatus: 'QUOTED', askedAt: '2026-12-01T10:00:00Z', quote: { id: `q-${id}`, status: 'SENT', total: 30000, currency: 'MKD' }, booking: null, ...extra })
const offer = (id) => ({ quoteId: `q-${id}`, vendorName: 'Студио Светлина', version: 1, total: 30000, comparableTotal: 30000, optionalTotal: 0, currency: 'MKD', included: ['Фото'], optional: [] })

async function show(component, props) {
  const wrapper = mount(component, { props, attachTo: document.body, global: { plugins: [i18n], stubs: { teleport: true, transition: true, 'router-link': { template: '<a><slot/></a>' } } } })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  i18n.global.locale.value = 'mk'
  onboardingStore.eventId = 'e-1'
  m.roles = []
  for (const group of [m.quotes, m.bookings, m.transfer]) Object.values(group).forEach((fn) => fn.mockReset().mockResolvedValue(ok(null)))
  m.quotes.compare.mockResolvedValue(ok([]))
  m.bookings.deals.mockResolvedValue(ok([]))
  m.bookings.schedule.mockResolvedValue(ok([]))
  m.agency.mockReset().mockResolvedValue(null)
  m.confirm.mockReset().mockResolvedValue(true)
  m.push.mockReset()
})

describe('the couple and their vendors', () => {
  it('shows this event only, and accepts after asking', async () => {
    m.quotes.compare.mockResolvedValue(ok([offer('a'), offer('b')]))
    m.bookings.deals.mockResolvedValue(ok([deal('a'), deal('b', { eventId: 'another' })]))
    const wrapper = await show(QuoteComparisonPage)
    expect(wrapper.find('[data-testid="accept-q-b"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="deal-b"]').exists()).toBe(false)

    m.confirm.mockResolvedValueOnce(false)
    await wrapper.get('[data-testid="accept-q-a"]').trigger('click')
    await flushPromises()
    expect(m.quotes.accept).not.toHaveBeenCalled()

    await wrapper.get('[data-testid="accept-q-a"]').trigger('click')
    await flushPromises()
    expect(m.quotes.accept).toHaveBeenCalledWith('q-a')
  })

  it('says why an offer could not be accepted, after reading the page again', async () => {
    m.quotes.compare.mockResolvedValueOnce(ok([offer('a')])).mockResolvedValue(ok([]))
    m.bookings.deals.mockResolvedValue(ok([deal('a')]))
    m.quotes.accept.mockRejectedValue(new ApiError({ errorCode: 'BR_VALIDATION_FAILED', status: 422, detail: 'Понудата истече. Побарај нова од добавувачот.' }))
    const wrapper = await show(QuoteComparisonPage)
    await wrapper.get('[data-testid="accept-q-a"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('Понудата истече')
    expect(wrapper.find('[data-testid="accept-q-a"]').exists()).toBe(false)
  })

  it('cancels only with a reason, and never offers the vendor\'s own buttons', async () => {
    m.bookings.deals.mockResolvedValue(ok([deal('a', { booking: booking() })]))
    const wrapper = await show(QuoteComparisonPage)
    expect(wrapper.find('[data-testid="confirm-booking"]').exists()).toBe(false)
    await wrapper.get('[data-testid="cancel-booking"]').trigger('click')
    expect(wrapper.get('[data-testid="cancel-booking-confirm"]').attributes('disabled')).toBeDefined()
    await wrapper.get('textarea').setValue('Променет датум')
    await wrapper.get('form.cancel').trigger('submit')
    await flushPromises()
    expect(m.bookings.cancel).toHaveBeenCalledWith('b-1', 'Променет датум')
  })

  it('points somewhere when nobody was asked yet', async () => {
    publicHas.vendors = true
    expect((await show(QuoteComparisonPage)).text()).toContain(mk.deals.findVendors)
  })

  it('with an empty directory leads back to the event, not to a vendor sign-up', async () => {
    publicHas.vendors = false
    const text = (await show(QuoteComparisonPage)).text()
    expect(text).toContain(mk.deals.noDirectoryBody)
    expect(text).toContain(mk.deals.backToEvent)
    expect(text).not.toContain(mk.deals.findVendors)
    publicHas.vendors = true
  })
})

describe('the vendor and an inquiry', () => {
  it('writes a quote; the total is for the eye, never sent', async () => {
    m.quotes.history.mockResolvedValue(ok([]))
    const wrapper = await show(VendorQuotePanel, { inquiryId: 'i-1' })
    await wrapper.get('[data-testid="write-quote"]').trigger('click')
    await wrapper.get('form.editor').trigger('submit')
    expect(m.quotes.create).not.toHaveBeenCalled()
    expect(wrapper.get('[role="alert"]').text()).toBe(mk.deals.form.titleMissing)

    await wrapper.get('[data-testid="quote-name"]').setValue('Цел ден')
    await wrapper.get('[data-testid="item-description-0"]').setValue('Фотографија')
    await wrapper.get('[data-testid="item-price-0"]').setValue('30000')
    await wrapper.get('[data-testid="quote-travel"]').setValue('500')
    m.quotes.preview.mockResolvedValue(ok({ subtotal: 30500, tax: 0, total: 30500 }))
    await wrapper.get('form.editor').trigger('submit')
    await flushPromises()
    // What the client will read, with the server's sums, before anything is sent.
    expect(m.quotes.create).not.toHaveBeenCalled()
    expect(wrapper.get('[data-testid="offer-total"]').text()).toContain('30.500')
    await wrapper.get('[data-testid="send-quote"]').trigger('click')
    await flushPromises()
    const [inquiry, body] = m.quotes.create.mock.calls[0]
    expect(inquiry).toBe('i-1')
    expect(body).toMatchObject({ title: 'Цел ден', items: [{ description: 'Фотографија', quantity: 1, unit: null, unitPrice: 30000, optionalAddOn: false }], travelAmount: 500, currency: 'MKD', startsAt: null, expiresAt: null })
    expect(body).not.toHaveProperty('total')
  })

  it('confirms the date the client accepted, and records a payment', async () => {
    m.quotes.history.mockResolvedValue(ok([{ id: 'q-1', status: 'ACCEPTED', version: 1, total: 30000, currency: 'MKD', items: [] }]))
    m.bookings.forInquiry.mockResolvedValueOnce(ok(booking())).mockResolvedValue(ok(booking({ stage: 'CONFIRMED', vendorConfirmedAt: '2026-12-21T10:00:00Z' })))
    m.bookings.schedule.mockResolvedValue(ok([{ id: 'p-1', kind: 'DEPOSIT', label: 'Аванс', dueDate: '2027-01-01', amountDue: 9000, amountPaid: 4000 }]))
    const wrapper = await show(VendorQuotePanel, { inquiryId: 'i-1' })
    expect(wrapper.find('[data-testid="write-quote"]').exists()).toBe(false)
    await wrapper.get('[data-testid="confirm-booking"]').trigger('click')
    await flushPromises()
    expect(m.bookings.confirmAsVendor).toHaveBeenCalledWith('b-1')
    expect(wrapper.get('[data-testid="booking-stage"]').text()).toBe(mk.deals.stage.CONFIRMED)
    await wrapper.get('[data-testid="payment-plan"] button').trigger('click')
    await flushPromises()
    expect(m.bookings.recordPayment).toHaveBeenCalledWith('p-1', 5000)
  })

  it('does not let staff without that right name a price', async () => {
    m.quotes.history.mockResolvedValue(ok([]))
    const wrapper = await show(VendorQuotePanel, { inquiryId: 'i-1', mayWrite: false })
    expect(wrapper.find('[data-testid="write-quote"]').exists()).toBe(false)
  })
})

describe('handing an event to the client', () => {
  it('is only for the agency owner, on the agency\'s own event', async () => {
    expect((await show(EventTransferCard, { eventId: 'e-1' })).find('[data-testid="event-transfer"]').exists()).toBe(false)
    m.roles = ['AGENCY']
    m.agency.mockResolvedValueOnce({ agencyName: 'Ivy' })
    expect((await show(EventTransferCard, { eventId: 'e-1' })).find('[data-testid="event-transfer"]').exists()).toBe(false)
  })

  it('previews first, then transfers and leaves the event', async () => {
    m.roles = ['AGENCY']
    m.transfer.preview.mockResolvedValue(ok({ eventName: 'Свадба', toUserEmail: 'ana@ivy.test', continuingEntitlements: [] }))
    const wrapper = await show(EventTransferCard, { eventId: 'e-1' })
    await wrapper.get('#transfer-email').setValue('ana@ivy.test')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(m.transfer.transfer).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('ana@ivy.test')
    await wrapper.get('[data-testid="transfer-confirm"]').trigger('click')
    await flushPromises()
    expect(m.transfer.transfer).toHaveBeenCalledWith('e-1', 'ana@ivy.test', false)
    expect(m.push).toHaveBeenCalledWith({ name: 'agency.events', params: { lang: 'mk' } })
  })
})
