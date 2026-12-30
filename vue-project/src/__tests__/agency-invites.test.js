import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import mk from '@/i18n/locales/mk.json'
import en from '@/i18n/locales/en.json'
import sq from '@/i18n/locales/sq.json'

/** An agency's invitations: sending them, answering them, and a couple ending the arrangement. */

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), del: vi.fn() }))
const auth = vi.hoisted(() => ({
  roles: new Set(),
  email: '',
  logout: vi.fn(),
  refreshAccessToken: vi.fn(async () => ({})),
}))
const push = vi.hoisted(() => vi.fn())
const setEventId = vi.hoisted(() => vi.fn())
const route = vi.hoisted(() => ({ params: { lang: 'mk' }, query: { token: 'tok' }, fullPath: '/mk/agency-invite?token=tok' }))

vi.mock('@/services/api', () => ({ api }))
vi.mock('@/services/auth.service', () => ({
  hasRole: (role) => auth.roles.has(role),
  isAuthenticated: () => Boolean(auth.email),
  logout: auth.logout,
  refreshAccessToken: auth.refreshAccessToken,
}))
vi.mock('@/services/jwt', () => ({ decodeJwtPayload: () => ({ email: auth.email }) }))
vi.mock('@/services/eventSelection.service', () => ({
  resolveCurrentEvent: vi.fn(async () => ({ eventId: 'e1', eventCount: 1 })),
}))
vi.mock('@/store/onboarding.store', () => ({ setEventId }))
vi.mock('vue-router', () => ({
  useRoute: () => route,
  useRouter: () => ({ push }),
  RouterLink: { props: ['to'], template: '<a :href="typeof to === \'string\' ? to : to.path"><slot /></a>' },
}))

const AgencyInvitesPanel = (await import('@/components/agency/AgencyInvitesPanel.vue')).default
const AgencyInvitePage = (await import('@/pages/auth/AgencyInvitePage.vue')).default
const EventAgencyCard = (await import('@/components/collaborators/EventAgencyCard.vue')).default
const { PENDING_INVITE_KEY, pendingInvitePath, rememberInvite } = await import('@/services/agencyInvite.service')
const { landingAfterAuth } = await import('@/router/landing')

const ok = (data) => ({ success: true, data })
const i18n = createI18n({ legacy: false, locale: 'mk', messages: { mk } })
const show = async (component, props = {}) => {
  const wrapper = mount(component, {
    props,
    global: { plugins: [i18n], stubs: { AuthShell: { template: '<div><slot /></div>' } } },
  })
  await flushPromises()
  return wrapper
}

const preview = (kind, status = 'PENDING') =>
  ok({ kind, status, agencyName: 'Бела Свадба', email: 'nov@ivy.test' })

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  auth.roles.clear()
  auth.email = ''
})

describe('sending', () => {
  it('shows the link to pass on, and says when the email did not go out', async () => {
    api.get.mockResolvedValue(ok([]))
    api.post.mockResolvedValue(ok({ invite: { id: '1', email: 'nov@ivy.test' }, token: 'abc', emailSent: false }))
    const panel = await show(AgencyInvitesPanel, { kind: 'TEAM' })

    await panel.find('input[type=email]').setValue('nov@ivy.test')
    await panel.find('form').trigger('submit')
    await flushPromises()

    expect(api.post).toHaveBeenCalledWith('/agency/invites', { kind: 'TEAM', email: 'nov@ivy.test' })
    expect(panel.find('.fresh input').element.value).toContain('/mk/agency-invite?token=abc')
    expect(panel.text()).toContain('не замина')
  })

  it('offers resend and withdraw until it is accepted', async () => {
    api.get.mockResolvedValue(ok([
      { id: '1', email: 'a@ivy.test', status: 'PENDING', expiresAt: '2026-12-28T10:00:00' },
      { id: '2', email: 'b@ivy.test', status: 'ACCEPTED', expiresAt: '2026-12-28T10:00:00' },
    ]))
    const panel = await show(AgencyInvitesPanel, { kind: 'CLIENT' })
    const [open, accepted] = panel.findAll('li')

    expect(open.text()).toContain('28.12.2026')
    expect(accepted.findAll('button')).toHaveLength(0)
    await open.findAll('button')[1].trigger('click')
    expect(api.del).toHaveBeenCalledWith('/agency/invites/1')
  })
})

describe('the list (AG-51)', () => {
  it('says who invited, for which role, until when, and whether it was accepted', async () => {
    api.get.mockResolvedValue(ok([
      { id: '1', email: 'a@ivy.test', status: 'PENDING', expiresAt: '2027-01-06T23:30:00', invitedByName: 'Ирена Илиева' },
      { id: '2', email: 'b@ivy.test', status: 'ACCEPTED', expiresAt: '2027-01-06T10:00:00', acceptedAt: '2027-01-02T08:05:00.123', invitedByName: null },
      { id: '3', email: 'c@ivy.test', status: 'EXPIRED', expiresAt: '2026-12-20T10:00:00' },
    ]))
    const [open, accepted, expired] = (await show(AgencyInvitesPanel, { kind: 'TEAM' })).findAll('li').map((line) => line.text())
    expect(open).toContain('Улога: член на тимот · покани Ирена Илиева')
    // 23:30 UTC is already the next day here.
    expect(open).toContain('важи до 07.01.2027, 00:30')
    expect(accepted).toContain('Прифатена · 02.01.2027, 09:05')
    expect(accepted).not.toContain('покани')
    expect(expired).toContain('истече на 20.12.2026, 11:00')
  })
})

describe('answering', () => {
  it('asks a stranger to sign in with the invited address and remembers the invitation', async () => {
    api.get.mockResolvedValue(preview('TEAM'))
    const page = await show(AgencyInvitePage)

    expect(page.text()).toContain('nov@ivy.test')
    expect(page.find('form').exists()).toBe(false)
    expect(pendingInvitePath('mk')).toBe('/mk/agency-invite?token=tok')
  })

  it('does not offer to accept from another account', async () => {
    auth.email = 'drug@ivy.test'
    api.get.mockResolvedValue(preview('TEAM'))
    const page = await show(AgencyInvitePage)

    expect(page.find('form').exists()).toBe(false)
    await page.find('button').trigger('click')
    expect(auth.logout).toHaveBeenCalled()
  })

  it('joins the team and opens the agency with the new role', async () => {
    auth.email = 'Nov@ivy.test'
    api.get.mockResolvedValue(preview('TEAM'))
    api.post.mockResolvedValue(ok({ kind: 'TEAM' }))
    auth.refreshAccessToken.mockImplementation(async () => auth.roles.add('AGENCY_MEMBER'))
    const page = await show(AgencyInvitePage)

    await page.find('form').trigger('submit')
    await flushPromises()

    expect(api.post).toHaveBeenCalledWith('/agency-invites/accept', { token: 'tok', eventId: null })
    expect(push).toHaveBeenCalledWith('/mk/agency/dashboard')
    expect(localStorage.getItem(PENDING_INVITE_KEY)).toBeNull()
  })

  it('lets a couple choose which wedding to connect', async () => {
    auth.email = 'nov@ivy.test'
    api.get.mockImplementation(async (path) => (path.endsWith('my-events')
      ? ok([{ id: 'e1', name: 'Прва', date: '2027-06-12' }, { id: 'e2', name: 'Втора', date: null }])
      : preview('CLIENT')))
    api.post.mockResolvedValue(ok({ kind: 'CLIENT', eventId: 'e2' }))
    const page = await show(AgencyInvitePage)

    await page.find('select').setValue('e2')
    await page.find('form').trigger('submit')
    await flushPromises()

    expect(api.post).toHaveBeenCalledWith('/agency-invites/accept', { token: 'tok', eventId: 'e2' })
    expect(setEventId).toHaveBeenCalledWith('e2')
  })

  it('says why a dead invitation does not open, and forgets it', async () => {
    rememberInvite('tok')
    api.get.mockResolvedValue(preview('TEAM', 'EXPIRED'))
    const page = await show(AgencyInvitePage)

    expect(page.text()).toContain(mk.agencyInvite.dead.EXPIRED)
    expect(pendingInvitePath()).toBeNull()
  })

  it('keeps the invitation when the server did not answer', async () => {
    rememberInvite('tok')
    api.get.mockRejectedValue(Object.assign(new Error('x'), { status: 503 }))
    const page = await show(AgencyInvitePage)

    expect(page.text()).toContain(mk.agencyInvite.dead.FAILED)
    expect(pendingInvitePath()).not.toBeNull()
  })

  it('brings somebody back to the invitation after signing in, for a week', async () => {
    rememberInvite('tok')
    await expect(landingAfterAuth('mk')).resolves.toBe('/mk/agency-invite?token=tok')

    localStorage.setItem(PENDING_INVITE_KEY, JSON.stringify({ token: 'tok', at: Date.now() - 8 * 86400000 }))
    await expect(landingAfterAuth('mk')).resolves.toBe('/mk/dashboard/events/overview')
  })
})

describe('the couple\'s card', () => {
  it('disconnects only after a second click', async () => {
    api.get.mockResolvedValue(ok({ agencyName: 'Бела Свадба', canDisconnect: true }))
    const card = await show(EventAgencyCard, { eventId: 'e1' })

    await card.find('button').trigger('click')
    expect(api.del).not.toHaveBeenCalled()
    await card.findAll('button')[1].trigger('click')
    await flushPromises()

    expect(api.del).toHaveBeenCalledWith('/events/e1/agency-link')
    expect(card.find('[data-testid=event-agency]').exists()).toBe(false)
  })

  it('gives the agency no button, and is absent without an agency', async () => {
    api.get.mockResolvedValue(ok({ agencyName: 'Бела Свадба', canDisconnect: false }))
    expect((await show(EventAgencyCard, { eventId: 'e1' })).findAll('button')).toHaveLength(0)
    api.get.mockResolvedValue(ok(null))
    expect((await show(EventAgencyCard, { eventId: 'e2' })).find('section').exists()).toBe(false)
  })
})

it('says the same things in all three languages', () => {
  const keys = (value, path = '') => Object.entries(value).flatMap(([k, v]) =>
    (typeof v === 'object' ? keys(v, `${path}${k}.`) : [`${path}${k}`]))
  for (const block of ['agencyInvites', 'agencyInvite', 'eventAgency']) {
    expect(keys(en[block])).toEqual(keys(mk[block]))
    expect(keys(sq[block])).toEqual(keys(mk[block]))
  }
})
