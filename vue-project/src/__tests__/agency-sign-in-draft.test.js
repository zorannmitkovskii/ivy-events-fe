import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import en from '@/i18n/locales/en.json'

/**
 * AG-38: signing in to the agency workspace with an invitation left in this
 * browser. It used to become the agency's event on its own; now it is saved
 * only from "Import draft", once, to the owner chosen there.
 */

const createFull = vi.fn()
const getAll = vi.fn()
const push = vi.fn()
const roles = new Set()

vi.mock('@/services/eventFull.service', () => ({ eventFullService: { createFull: (...a) => createFull(...a) } }))
vi.mock('@/services/events.service', () => ({ eventsService: { getAll: (...a) => getAll(...a) } }))
vi.mock('@/services/auth.service', () => ({ hasRole: (r) => roles.has(r), isAuthenticated: () => true, getUsername: () => null }))
vi.mock('vue-router', async () => ({
  ...(await vi.importActual('vue-router')),
  useRoute: () => ({ params: { lang: 'en' }, query: {} }),
  useRouter: () => ({ push }),
}))

const draft = await import('@/store/invitationDraft.store')
const { landingAfterAuth } = await import('@/router/landing')
const { resumePersonalDraft } = await import('@/composables/usePersonalDraft')
const { agencyDestination, vendorDestination } = await import('@/utils/agencyDestination')
const google = await import('@/services/googleOAuth')
const DraftImportCard = (await import('@/components/agency/DraftImportCard.vue')).default

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en } })
const created = { data: { data: { event: { id: 'ev-1' } } } }

function guestDraft() {
  const clientRequestId = draft.getDraftClientRequestId()
  draft.setDraftFullPayload({ name: 'Ana & Marko', categoryType: 'WEDDING', invitationName: 'coastal-breeze', clientRequestId })
  return clientRequestId
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  draft.clearDraft()
  roles.clear()
  vi.resetAllMocks()
  getAll.mockResolvedValue({ data: [] })
  createFull.mockResolvedValue(created)
})

describe('which address is the agency workspace', () => {
  it('knows its pages in every language, and nothing that only looks like them', () => {
    for (const yes of ['/mk/agency/dashboard', '/sq/agency/events?status=DRAFT', '/en/agency', '/mk/org/users']) {
      expect(agencyDestination(yes)).toBe(yes)
    }
    for (const no of ['/mk/agency-invite?token=1', '//x/agency', 'https://x.test/mk/agency', '/mk/dashboard/events', undefined, ['/mk/agency']]) {
      expect(agencyDestination(no)).toBe('')
    }
  })
})

describe('signing in with a draft on this device', () => {
  it('leaves it alone on the way to an agency page, whoever signs in', async () => {
    guestDraft()
    roles.add('USER')
    expect(await resumePersonalDraft('mk', '/mk/agency/dashboard')).toBeNull()
    expect(getAll).not.toHaveBeenCalled()
    expect(createFull).not.toHaveBeenCalled()
    expect(draft.getDraftFullPayload()).not.toBeNull()
  })

  it.each(['AGENCY', 'AGENCY_MEMBER'])('leaves it alone for %s with no page asked for', async (role) => {
    guestDraft()
    roles.add(role)
    expect(await resumePersonalDraft('mk')).toBeNull()
    expect(createFull).not.toHaveBeenCalled()
  })

  it('still saves a personal account\'s invitation, as before', async () => {
    guestDraft()
    roles.add('USER')
    expect(await resumePersonalDraft('mk')).toMatchObject({ query: { eventId: 'ev-1', saved: '1' } })
    expect(createFull).toHaveBeenCalledTimes(1)
  })
})

describe('where the sign-in ends', () => {
  it('opens the agency page that was asked for', async () => {
    roles.add('AGENCY')
    expect(await landingAfterAuth('mk', '/mk/agency/tasks')).toBe('/mk/agency/tasks')
  })

  it('sends an account without an agency there too: the router explains it', async () => {
    for (const role of ['USER', 'VENDOR']) {
      roles.clear()
      roles.add(role)
      expect(await landingAfterAuth('mk', '/mk/agency/tasks')).toBe('/mk/agency/tasks')
    }
  })
})

describe('the vendor panel', () => {
  const inquiry = '/mk/vendor/inbox?inquiry=i-1'

  it('is told from the public directory', () => {
    expect(vendorDestination(inquiry)).toBe(inquiry)
    for (const no of ['/mk/vendors', '/mk/vendors/photography/studio', '//x/vendor', 'https://x.test/mk/vendor', undefined]) {
      expect(vendorDestination(no)).toBe('')
    }
  })

  it.each(['VENDOR', 'VENDOR_MEMBER'])('opens the inquiry a signed-out %s came for, and the home without one', async (role) => {
    roles.add(role)
    expect(await landingAfterAuth('mk', inquiry)).toBe(inquiry)
    expect(await landingAfterAuth('mk')).toBe('/mk/vendor/home')
    expect(await landingAfterAuth('mk', '/mk/vendors')).toBe('/mk/vendor/home')
  })

  it.each(['VENDOR', 'VENDOR_MEMBER'])('leaves the draft alone for %s with no page asked for (VD-03)', async (role) => {
    guestDraft()
    roles.add(role)
    expect(await resumePersonalDraft('mk')).toBeNull()
    expect(createFull).not.toHaveBeenCalled()
    expect(draft.getDraftFullPayload()).not.toBeNull()
  })

  it('does not turn a draft in this browser into an event on the way there', async () => {
    guestDraft()
    roles.add('VENDOR')
    expect(await resumePersonalDraft('mk', inquiry)).toBeNull()
    expect(createFull).not.toHaveBeenCalled()
  })
})

describe('the page asked for, through Google', () => {
  it('survives the sign-out in between and is read once', () => {
    sessionStorage.setItem('google_oauth_pending', '1')
    sessionStorage.setItem('google_oauth_redirect', '/mk/agency/tasks')
    expect(google.pendingGoogleRedirect()).toBe('/mk/agency/tasks')

    const start = vi.fn()
    google.resumePendingGoogleSignIn(start)
    expect(start).toHaveBeenCalledWith({ redirect: '/mk/agency/tasks' })
    expect(google.pendingGoogleRedirect()).toBe('')

    expect(google.takeGoogleRedirect()).toBe('/mk/agency/tasks')
    expect(google.takeGoogleRedirect()).toBe('')
  })
})

describe('"Import draft" on the agency home', () => {
  const render = (forAgency = true) => mount(DraftImportCard, {
    props: { forAgency },
    global: { plugins: [i18n], stubs: { teleport: true, Transition: false } },
  })
  const payload = () => createFull.mock.calls.at(-1)[0]

  it('shows nothing without a draft', () => {
    expect(render().find('[data-testid="draft-import"]').exists()).toBe(false)
  })

  it.each([['agency', false], ['personal', true]])('saves once, as %s, only after the choice', async (owner, personal) => {
    const key = guestDraft()
    const card = render()
    await card.get('[data-testid="draft-import-open"]').trigger('click')
    expect(card.get('[data-testid="draft-import-confirm"]').element.disabled).toBe(true)
    expect(createFull).not.toHaveBeenCalled()

    await card.get(`input[value="${owner}"]`).setValue()
    const form = card.get('form')
    form.trigger('submit')
    form.trigger('submit')
    await flushPromises()

    expect(createFull).toHaveBeenCalledTimes(1)
    expect(payload()).toMatchObject({ clientRequestId: key, personal })
    expect(push).toHaveBeenCalledWith({ path: '/en/invitations/coastal-breeze', query: { edit: 'true', eventId: 'ev-1', saved: '1' } })
    expect(draft.getDraftFullPayload()).toBeNull()
  })

  it('keeps the draft and its key when the save fails, and says so', async () => {
    const key = guestDraft()
    createFull.mockRejectedValueOnce(new Error('offline'))
    const card = render()
    await card.get('[data-testid="draft-import-open"]').trigger('click')
    await card.get('input[value="agency"]').setValue()
    await card.get('form').trigger('submit')
    await flushPromises()

    expect(card.find('[role="alert"]').exists()).toBe(true)
    expect(push).not.toHaveBeenCalled()
    await card.get('form').trigger('submit')
    await flushPromises()
    expect(payload().clientRequestId).toBe(key)
  })

  it('offers a member only their own', async () => {
    guestDraft()
    const card = render(false)
    await card.get('[data-testid="draft-import-open"]').trigger('click')
    expect(card.findAll('input[type="radio"]').map((r) => r.element.value)).toEqual(['personal'])
  })
})
