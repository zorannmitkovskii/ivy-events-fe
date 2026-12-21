import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { reactive } from 'vue'
import mk from '@/i18n/locales/mk.json'
import en from '@/i18n/locales/en.json'
import sq from '@/i18n/locales/sq.json'

/**
 * After "Save" a couple landed on the overview with nothing that said how to
 * publish; "Make an invitation" asked for an account before anything else.
 */
const h = vi.hoisted(() => ({ roles: [], authed: false, replace: vi.fn(), getById: vi.fn(), packages: vi.fn() }))
vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { lang: 'mk' }, query: {} }),
  useRouter: () => ({ replace: h.replace }),
}))
vi.mock('@/services/auth.service', () => ({ hasRole: (r) => h.roles.includes(r), isAuthenticated: () => h.authed }))
vi.mock('@/services/events.service', () => ({ eventsService: { getById: h.getById } }))
vi.mock('@/services/package.service', () => ({ packageService: { listByCategory: h.packages } }))
vi.mock('@/store/onboarding.store', () => ({ onboardingStore: reactive({ eventId: 'ev-1' }) }))

const { canOfferPublish } = await import('@/utils/publishStep')
const { lowestPrice } = await import('@/composables/usePublishPrice')
const { useCreateInvitationLink } = await import('@/composables/useCreateInvitationLink')
const Page = (await import('@/pages/dashboard/InvitationSavedPage.vue')).default

const i18n = createI18n({ legacy: false, locale: 'mk', messages: { mk } })
const link = { props: ['to'], template: '<a :data-to="JSON.stringify(to)"><slot /></a>' }
async function render() {
  const w = mount(Page, { global: { plugins: [i18n], stubs: { RouterLink: link, 'router-link': link } } })
  await flushPromises()
  return w
}

beforeEach(() => {
  h.roles = []
  h.authed = false
  h.replace.mockReset()
  h.getById.mockReset().mockResolvedValue({ status: 'DRAFT', categoryType: 'WEDDING', invitation: { invitationName: 'invitations/coastal-breeze' } })
  h.packages.mockReset().mockResolvedValue([{ price: 3000 }, { price: 2500, currentPrice: 1990 }])
})

describe('who is offered publishing', () => {
  it('a draft invitation, and nothing else', () => {
    expect(canOfferPublish({ status: 'DRAFT', category: 'WEDDING' })).toBe(true)
    expect(canOfferPublish({ status: 'ACTIVE', category: 'WEDDING' })).toBe(false)
    expect(canOfferPublish({ status: 'DRAFT', category: 'GALLERY' })).toBe(false)
    expect(canOfferPublish({ status: 'DRAFT', hasInvitation: false })).toBe(false)
    h.roles = ['AGENCY']
    expect(canOfferPublish({ status: 'DRAFT', category: 'WEDDING' })).toBe(false)
  })

  it('the price is the lowest one charged now, never an invented one', () => {
    expect(lowestPrice([{ price: 3000 }, { price: 2500, currentPrice: 1990 }])).toEqual({ amount: 1990, currency: 'MKD' })
    expect(lowestPrice([])).toBeNull()
  })
})

describe('the screen after saving a draft', () => {
  it('says it is saved and leads to publishing, previewing and editing', async () => {
    const w = await render()
    expect(w.text()).toContain('Поканата е зачувана')
    expect(w.get('[data-testid="publish-price"]').text()).toMatch(/1[.,\s ]?990/)
    expect(w.get('[data-testid="publish-cta"]').attributes('data-to')).toContain('dashboard.packages')
    expect(w.get('[data-testid="saved-preview"]').attributes('data-to')).toContain('/mk/invitations/coastal-breeze')
    expect(w.get('[data-testid="saved-edit"]').attributes('data-to')).toContain('"edit":"true"')
    expect(h.replace).not.toHaveBeenCalled()
  })

  it('a published event goes on to its overview', async () => {
    h.getById.mockResolvedValue({ status: 'ACTIVE', categoryType: 'WEDDING' })
    await render()
    expect(h.replace).toHaveBeenCalledWith({ name: 'dashboard.overview', params: { lang: 'mk' } })
  })

  it('still offers publishing when the prices cannot be read', async () => {
    h.packages.mockRejectedValue(new Error('x'))
    const w = await render()
    expect(w.find('[data-testid="publish-price"]').exists()).toBe(false)
    expect(w.find('[data-testid="publish-cta"]').exists()).toBe(true)
  })

  it('has every text in the three languages', () => {
    for (const l of [en, sq]) expect(Object.keys(l.publishStep)).toEqual(Object.keys(mk.publishStep))
  })
})

describe('"Make an invitation"', () => {
  it('takes a visitor straight into making one', () => {
    expect(useCreateInvitationLink().value).toEqual({ name: 'EventCategoryPage', params: { lang: 'mk' } })
  })
  it('keeps a signed-in person on the way to their own workspace', () => {
    h.authed = true
    expect(useCreateInvitationLink().value.name).toBe('signup')
  })
})
