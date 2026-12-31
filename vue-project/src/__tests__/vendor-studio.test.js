import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import VendorHomePage from '@/pages/vendorDashboard/VendorHomePage.vue'
import VendorInboxPage from '@/pages/vendorDashboard/VendorInboxPage.vue'
import PublicInquiryForm from '@/components/vendor/PublicInquiryForm.vue'
import VendorMicrosite from '@/components/vendor/VendorMicrosite.vue'
import en from '@/i18n/locales/en.json'

/**
 * The vendor studio (2026 vendor design): the home, the inbox pipeline, the
 * public inquiry form and the microsite's new sections.
 */

const service = vi.hoisted(() => ({
  home: vi.fn(),
  // No paged inbox, as on a server before IVA-12: the screen falls back to the old list.
  inboxPage: vi.fn(),
  inbox: vi.fn(),
  metrics: vi.fn(),
  thread: vi.fn(),
  reply: vi.fn(),
  setWorkflow: vi.fn(),
  history: vi.fn(),
  resend: vi.fn(),
  saveNote: vi.fn(),
  enterInquiry: vi.fn(),
  clientSuggestions: vi.fn(),
  linkClient: vi.fn(),
  people: vi.fn(),
  planInquiry: vi.fn(),
  sendPublicInquiry: vi.fn(),
}))

vi.mock('@/services/vendorWorkspace.service', () => ({
  vendorWorkspaceService: service,
  unwrap: (response) => response?.data ?? response ?? null,
}))
vi.mock('@/services/inquiries.service', () => ({ inquiriesService: { respond: vi.fn() } }))
vi.mock('@/services/publicCatalog.service', () => ({
  publicCatalogService: { vendorTypes: vi.fn().mockResolvedValue({ data: [] }), eventCategories: vi.fn().mockResolvedValue({ data: [] }) },
}))
vi.mock('vue-router', async () => ({
  ...(await vi.importActual('vue-router')),
  useRoute: () => ({ params: { lang: 'en' }, query: {} }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(async () => {}) }),
}))

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en } })
const stubs = { RouterLink: { props: ['to'], template: '<a class="router-link" :data-to="JSON.stringify(to)"><slot /></a>' } }
const mountWith = (component, props = {}) => mount(component, { props, global: { plugins: [i18n], stubs } })

const HOME = {
  vendor: { id: 'v-1', name: 'Studio Lumière', type: 'PHOTOGRAPHY', slug: 'studio-lumiere', city: 'Skopje', approvalStatus: 'APPROVED' },
  kpis: { newInquiries: 1, awaitingReply: 2, upcomingEngagements: 2, micrositePublished: false },
  activities: [
    { kind: 'INQUIRY_NEW', inquiryId: 'i-1', name: 'Ivana Petrova', date: '2026-10-03' },
    { kind: 'MICROSITE_DRAFT' },
  ],
  readiness: { percent: 75, steps: [{ step: 'BASICS', done: true, missing: [] }, { step: 'PORTFOLIO', done: false, missing: ['cover'] }] },
  upcoming: [{ bookingId: 'b-1', title: 'North Summit', startsAt: '2026-10-17T09:00:00Z', status: 'HELD' }],
}

const inquiry = (overrides) => ({
  id: 'i-1', organizerName: 'Ivana Petrova', contactEmail: 'ivana@example.com', eventType: 'Wedding',
  eventDate: '2026-10-03T12:00:00Z', location: 'Skopje', guestCount: 120, requirements: 'Are you free?',
  status: 'SENT', workflowStatus: 'NEW', source: 'MICROSITE', createdAt: '2026-09-24T10:00:00Z', ...overrides,
})

beforeEach(() => {
  Object.values(service).forEach((fn) => fn.mockReset())
  service.metrics.mockResolvedValue({ data: { received: 2, byWorkflow: { NEW: 1, IN_CONVERSATION: 1 }, bySource: { MICROSITE: 1, IVY: 1 }, medianMinutes: 90 } })
  service.thread.mockResolvedValue({ data: [] })
})

describe('the vendor home', () => {
  it('leads with the inquiries and says what is keeping the page from bringing more', async () => {
    service.home.mockResolvedValue({ data: HOME })
    const wrapper = mountWith(VendorHomePage)
    await flushPromises()

    expect(wrapper.text()).toContain('Reply to Ivana Petrova')
    expect(wrapper.text()).toContain('Publish your public page')
    expect(wrapper.text()).toContain('75%')
    expect(wrapper.text()).toContain('Draft')
  })

  const nextOf = async (overrides) => {
    service.home.mockResolvedValue({ data: { ...HOME, ...overrides } })
    const wrapper = mountWith(VendorHomePage)
    await flushPromises()
    const link = wrapper.find('[data-testid="home-next"]')
    return { wrapper, text: link.exists() ? link.text() : null, to: link.exists() ? JSON.parse(link.attributes('data-to')) : null }
  }

  it('has one main step: the request, else the next date, else what the profile lacks', async () => {
    const request = await nextOf({})
    expect([request.text, request.to]).toEqual([en.vendorWork.home.next.INQUIRY_NEW, { name: 'vendor.inbox', query: { inquiry: 'i-1' } }])
    expect(request.wrapper.findAll('.btn-primary')).toHaveLength(1)

    const nudges = [{ kind: 'PROFILE_INCOMPLETE' }]
    const date = await nextOf({ activities: nudges })
    expect([date.text, date.to.name]).toEqual([en.vendorWork.home.next.UPCOMING, 'vendor.calendar'])

    const empty = await nextOf({ activities: nudges, upcoming: [], kpis: { ...HOME.kpis, newInquiries: 0, awaitingReply: 0, upcomingEngagements: 0 } })
    expect(empty.to.name).toBe('vendor.profile')
  })

  it('each figure opens a list of the same scope, and one it was not given is not a zero', async () => {
    const { wrapper } = await nextOf({})
    const targets = wrapper.findAll('.router-link.kpi').map((card) => JSON.parse(card.attributes('data-to')))
    expect(targets[0].query).toEqual({ workflow: 'NEW' })
    expect(targets[1].query).toEqual({ workflow: 'AWAITING' })

    // A number for a list on this page counts exactly the rows of that list.
    const busy = await nextOf({
      kpis: { newInquiries: 0, awaitingReply: 0, upcomingEngagements: 1, expiringQuotes: 1, heldDates: 2, micrositePublished: true },
      expiringQuotes: [{ quoteId: 'q-1', inquiryId: 'i-1', clientName: 'Ana', title: 'Full day', total: 500, currency: 'EUR', expiresAt: '2026-10-05T10:00:00Z' }],
      heldDates: [{ bookingId: 'b-1', title: 'A', startsAt: '2026-10-17T09:00:00Z', holdUntil: '2026-10-06T10:00:00Z' }, { bookingId: 'b-2', title: 'B', startsAt: '2026-10-18T09:00:00Z' }],
      nextConfirmed: { bookingId: 'b-9', title: 'Forum', startsAt: '2027-03-01T09:00:00Z' },
    })
    expect(busy.wrapper.findAll('[data-testid="expiring-list"] li')).toHaveLength(1)
    expect(busy.wrapper.findAll('[data-testid="held-list"] li')).toHaveLength(2)
    expect(busy.wrapper.get('[data-testid="next-confirmed"]').text()).toContain('Forum')

    const member = await nextOf({ activities: [], upcoming: [], kpis: { newInquiries: null, awaitingReply: null, upcomingEngagements: null, micrositePublished: false } })
    expect(member.wrapper.findAll('.kpi')).toHaveLength(1)
    expect(member.wrapper.text()).not.toContain(en.vendorWork.home.noUpcoming)
  })

  it('a home that did not load can be read again', async () => {
    service.home.mockRejectedValueOnce(new Error('down')).mockResolvedValue({ data: HOME })
    const wrapper = mountWith(VendorHomePage)
    await flushPromises()
    expect(wrapper.find('.kpi').exists()).toBe(false)
    await wrapper.get('[role="alert"] button').trigger('click')
    await flushPromises()
    expect(wrapper.find('.kpi').exists()).toBe(true)
  })
})

describe('the inbox', () => {
  it('shows each inquiry with its pipeline status and source, and asks the server to filter', async () => {
    service.inbox.mockResolvedValue({ data: [inquiry({}), inquiry({ id: 'i-2', organizerName: 'North Summit', source: 'IVY', workflowStatus: 'IN_CONVERSATION' })] })
    const wrapper = mountWith(VendorInboxPage)
    await flushPromises()

    const rows = wrapper.findAll('.request')
    expect(rows).toHaveLength(2)
    expect(rows[0].text()).toContain('Microsite')
    expect(rows[1].text()).toContain('In conversation')

    await wrapper.findAll('select').at(0).setValue('NEW')
    await flushPromises()
    expect(service.inbox).toHaveBeenLastCalledWith(expect.objectContaining({ workflow: 'NEW' }))
  })

  it('sends a reply and reloads, so the new status is the server\'s', async () => {
    service.inbox.mockResolvedValue({ data: [inquiry({})] })
    service.reply.mockResolvedValue({ data: {} })
    const wrapper = mountWith(VendorInboxPage)
    await flushPromises()

    await wrapper.find('textarea').setValue('Yes, we are free.')
    await wrapper.find('form.reply').trigger('submit')
    await flushPromises()

    expect(service.reply).toHaveBeenCalledWith('i-1', 'Yes, we are free.', { proposedDate: null, file: null })
    expect(service.inbox).toHaveBeenCalledTimes(2)
  })

  it('moves an inquiry by hand', async () => {
    service.inbox.mockResolvedValue({ data: [inquiry({})] })
    service.setWorkflow.mockResolvedValue({ data: inquiry({ workflowStatus: 'BOOKED' }) })
    const wrapper = mountWith(VendorInboxPage)
    await flushPromises()

    await wrapper.findAll('button').find((b) => b.text() === 'Mark as agreed').trigger('click')
    await flushPromises()

    expect(service.setWorkflow).toHaveBeenCalledWith('i-1', 'BOOKED', null, null)
    expect(wrapper.find('.request').text()).toContain('Agreed')
  })

  it('closes only with a reason, and shows what happened to the inquiry', async () => {
    service.inbox.mockResolvedValue({ data: [inquiry({})] })
    service.setWorkflow.mockResolvedValue({ data: inquiry({ workflowStatus: 'CLOSED' }) })
    service.history.mockResolvedValue({ data: [{ from: 'NEW', to: 'CLOSED', cause: null, reason: 'Wrong number', side: 'VENDOR', at: '2026-09-25T10:00:00Z' }] })
    const wrapper = mountWith(VendorInboxPage)
    await flushPromises()

    await wrapper.get('[data-testid="move-CLOSED"]').trigger('click')
    expect(service.setWorkflow).not.toHaveBeenCalled()
    document.querySelector('#inbox-lost').value = 'OTHER'
    document.querySelector('#inbox-lost').dispatchEvent(new Event('change'))
    document.querySelector('#inbox-reason').dispatchEvent(new Event('submit'))
    expect(service.setWorkflow).not.toHaveBeenCalled()
    document.querySelector('#inbox-reason-text').value = 'Wrong number'
    document.querySelector('#inbox-reason-text').dispatchEvent(new Event('input'))
    document.querySelector('#inbox-reason').dispatchEvent(new Event('submit'))
    await flushPromises()
    expect(service.setWorkflow).toHaveBeenCalledWith('i-1', 'CLOSED', 'Wrong number', 'OTHER')
    expect(wrapper.get('[data-testid="move-IN_CONVERSATION"]').text()).toBe(en.vendorWork.inbox.reopen)

    const history = wrapper.get('[data-testid="inquiry-history"]')
    history.element.open = true
    await history.trigger('toggle')
    await flushPromises()
    expect(history.text()).toContain('Wrong number')
  })

  it('offers another date alone, keeps the note to itself and sends a failed reply again', async () => {
    service.inbox.mockResolvedValue({ data: [inquiry({ askedBy: 'EXTERNAL', internalNote: 'Friend of Marko' })] })
    service.thread.mockResolvedValue({ data: [
      { id: 'm-3', authorRole: 'VENDOR', authorName: 'Studio', body: 'Also…', createdAt: '2026-09-24T12:00:00Z', emailedAt: null, deliveryError: 'FAILED' },
    ] })
    const wrapper = mountWith(VendorInboxPage)
    await flushPromises()
    expect(wrapper.get('[data-testid="reply-recipient"]').text()).toContain(en.vendorWork.inbox.askedBy.EXTERNAL)
    expect(wrapper.find('input[type="file"]').exists()).toBe(false)

    await wrapper.get('[data-testid="proposed-date-input"]').setValue('2026-10-10T18:00')
    await wrapper.get('form.reply').trigger('submit')
    await flushPromises()
    expect(service.reply).toHaveBeenCalledWith('i-1', '', { proposedDate: new Date('2026-10-10T18:00').toISOString(), file: null })

    await wrapper.get('[data-testid="resend"]').trigger('click')
    await flushPromises()
    expect(service.resend).toHaveBeenCalledWith('i-1', 'm-3')

    expect(wrapper.get('[data-testid="own-note"]').element.value).toBe('Friend of Marko')
    await wrapper.get('[data-testid="own-note"]').setValue('Call in May')
    await wrapper.get('form.own-note').trigger('submit')
    await flushPromises()
    expect(service.saveNote).toHaveBeenCalledWith('i-1', 'Call in May')
  })

  it('offers accept and decline only on an Ivy inquiry still waiting for them', async () => {
    service.inbox.mockResolvedValue({ data: [inquiry({ source: 'IVY' })] })
    const wrapper = mountWith(VendorInboxPage)
    await flushPromises()
    expect(wrapper.text()).toContain('Accept')

    service.inbox.mockResolvedValue({ data: [inquiry({ source: 'MICROSITE' })] })
    const microsite = mountWith(VendorInboxPage)
    await flushPromises()
    expect(microsite.text()).not.toContain('Accept')
  })

  it('says whether each reply to a microsite visitor was e-mailed, since that is the only way they read it', async () => {
    service.inbox.mockResolvedValue({ data: [inquiry({ source: 'MICROSITE' })] })
    service.thread.mockResolvedValue({ data: [
      { id: 'm-1', authorRole: 'ORGANIZER', authorName: 'Ivana', body: 'Are you free?', createdAt: '2026-09-24T10:00:00Z' },
      { id: 'm-2', authorRole: 'VENDOR', authorName: 'Studio', body: 'Yes!', createdAt: '2026-09-24T11:00:00Z', emailedAt: '2026-09-24T11:00:01Z' },
      { id: 'm-3', authorRole: 'VENDOR', authorName: 'Studio', body: 'Also…', createdAt: '2026-09-24T12:00:00Z', emailedAt: null },
    ] })
    const wrapper = mountWith(VendorInboxPage)
    await flushPromises()

    const labels = wrapper.findAll('[data-testid="reply-delivery"]').map((label) => label.text())
    expect(labels).toEqual([en.vendorWork.inbox.emailed, en.vendorWork.inbox.notEmailed])
  })

  it('says nothing about e-mail on an Ivy inquiry, whose client reads the thread in the app', async () => {
    service.inbox.mockResolvedValue({ data: [inquiry({ source: 'IVY' })] })
    service.thread.mockResolvedValue({ data: [
      { id: 'm-2', authorRole: 'VENDOR', authorName: 'Studio', body: 'Yes!', createdAt: '2026-09-24T11:00:00Z', emailedAt: null },
    ] })
    const wrapper = mountWith(VendorInboxPage)
    await flushPromises()

    expect(wrapper.find('[data-testid="reply-delivery"]').exists()).toBe(false)
  })
})

describe('the public inquiry form', () => {
  const fill = async (wrapper, overrides = {}) => {
    const values = { name: 'Ana', email: 'ana@example.com', date: '2099-10-03', city: 'Ohrid', message: 'A wedding for 80.', ...overrides }
    const inputs = wrapper.findAll('input')
    await inputs.at(0).setValue(values.name)
    await inputs.at(1).setValue(values.email)
    await wrapper.find('input[type="date"]').setValue(values.date)
    await wrapper.find('input[maxlength="80"]').setValue(values.city)
    await wrapper.find('textarea').setValue(values.message)
    await wrapper.find('[data-testid="inquiry-consent"]').setValue(true)
  }

  it('sends to the vendor by slug and thanks the visitor', async () => {
    service.sendPublicInquiry.mockResolvedValue({ data: { received: true } })
    const wrapper = mountWith(PublicInquiryForm, { slug: 'studio-lumiere' })
    await fill(wrapper)

    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(service.sendPublicInquiry).toHaveBeenCalledWith('studio-lumiere', expect.objectContaining({
      name: 'Ana', email: 'ana@example.com', city: 'Ohrid', consent: true, website: '',
    }))
    expect(wrapper.text()).toContain('Thank you!')
  })

  it('names a bad email before any request', async () => {
    const wrapper = mountWith(PublicInquiryForm, { slug: 'studio-lumiere' })
    await fill(wrapper, { email: 'not-an-email' })

    await wrapper.find('form').trigger('submit')

    expect(service.sendPublicInquiry).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Enter a valid email.')
  })

  it('never sends from the vendor\'s own preview', async () => {
    const wrapper = mountWith(PublicInquiryForm, { slug: 'studio-lumiere', disabled: true })
    await fill(wrapper)

    await wrapper.find('form').trigger('submit')

    expect(service.sendPublicInquiry).not.toHaveBeenCalled()
  })
})

describe('the microsite sections', () => {
  const vendor = { name: 'Studio Lumière', type: 'PHOTOGRAPHY', city: 'Skopje' }
  const media = [{ id: 'm-1', kind: 'IMAGE', url: '/a.jpg', title: 'Evening' }]
  const details = { tagline: 'Stories told with light.' }
  const content = {
    hero: { title: 'Studio Lumière', text: 'Stories told with light.' },
    services: [{ name: 'Weddings' }, { name: 'Conferences' }],
    gallery: [{ mediaId: 'm-1', caption: 'Evening' }],
    faq: [{ question: 'How early?', answer: 'As early as you can.' }],
  }

  it('draws services, FAQ and the contact form when switched on', () => {
    const wrapper = mountWith(VendorMicrosite, {
      vendor, media, details, content, theme: 'EDITORIAL', slug: 'studio-lumiere', sections: {},
    })

    expect(wrapper.findAll('.service-row')).toHaveLength(2)
    expect(wrapper.text()).toContain('How early?')
    expect(wrapper.text()).toContain('Stories told with light.')
    expect(wrapper.find('#ms-contact form').exists()).toBe(true)
  })

  it('hides what the vendor switched off, but never the form', () => {
    const wrapper = mountWith(VendorMicrosite, {
      vendor, media, details, content, theme: 'EDITORIAL', slug: 'studio-lumiere',
      sections: { gallery: false, services: false, faq: false },
    })

    expect(wrapper.find('.folio').exists()).toBe(false)
    expect(wrapper.find('.services').exists()).toBe(false)
    expect(wrapper.find('.faq').exists()).toBe(false)
    expect(wrapper.find('#ms-contact form').exists()).toBe(true)
  })
})
