import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import i18n from '@/i18n'
import mk from '@/i18n/locales/mk.json'

const auth = vi.hoisted(() => ({ roles: [] }))
const held = vi.hoisted(() => ({}))
const agency = vi.hoisted(() => vi.fn())
vi.mock('@/services/auth.service', () => ({
  getFullName: () => 'Ана Стојанова', logout: vi.fn(), getPackages: () => ['INV_PREMIUM', 'GALLERY_BASIC'], hasRole: (r) => auth.roles.includes(r), isAuthenticated: () => true,
}))
vi.mock('@/services/events.service', () => ({ eventsService: { getById: vi.fn(async (id) => ({ name: `Свадба ${id}`, status: 'DRAFT', categoryType: id === 'e-4' ? 'BIRTHDAY' : 'WEDDING' })) } }))
vi.mock('@/services/addOns.service', () => ({ addOnsService: { forEvent: vi.fn(async (id) => {
  if (!held[id]) throw new Error('offline')
  return { packages: held[id] }
}) } }))
vi.mock('@/services/package.service', () => ({ packageService: { listByCategory: vi.fn(async (category) =>
  (category === 'BIRTHDAY' ? ['INV_BASIC', 'INV_PRO'] : ['INV_BASIC', 'INV_PRO', 'INV_PREMIUM']).map((packageType) => ({ packageType }))) } }))
vi.mock('@/services/guests.service', () => ({ guestsService: { getStatusCounts: vi.fn(async () => ({ awaitingReply: 3 })) } }))
vi.mock('@/services/agencyInvite.service', () => ({ agencyInviteService: { eventAgency: agency } }))
vi.mock('@/composables/useWorkspaceEvents', async () => {
  const { ref } = await import('vue')
  return { default: () => ({ rows: ref([]), pinnedEvents: ref([]), load: vi.fn() }) }
})

const { onboardingStore } = await import('@/store/onboarding.store')
const { setEventPackages } = await import('@/store/eventPackages.store')
const SidebarNav = (await import('@/components/layout/SidebarNav.vue')).default
const SetupChecklist = (await import('@/components/dashboard/overview/SetupChecklist.vue')).default
const ShareApps = (await import('@/components/payment/ShareApps.vue')).default

const page = { template: '<i/>' }
const names = ['dashboard.packages', 'dashboard.invitations', 'dashboard.settings', 'dashboard.guests', 'dashboard.invitation-links']
const router = createRouter({ history: createMemoryHistory(), routes: [
  ...names.map((name) => ({ path: `/:lang/${name}`, name, component: page })),
  { path: '/:lang/:rest(.*)*', component: page },
] })

const render = async (component, props) => {
  const wrapper = mount(component, { props, global: { plugins: [i18n, router] } })
  await flushPromises()
  return wrapper
}

beforeEach(async () => {
  i18n.global.locale.value = 'mk'
  auth.roles = []
  Object.assign(held, { 'e-1': [], 'e-2': ['INV_PREMIUM', 'GALLERY_BASIC'], 'e-3': null, 'e-4': ['INV_BASIC'] })
  setEventPackages('', undefined)
  agency.mockReset().mockResolvedValue(null)
  onboardingStore.eventId = 'e-1'
  onboardingStore.selectedCategory = 'WEDDINGS'
  await router.push('/mk/dashboard/events/overview')
})

describe('the couple menu', () => {
  const labels = (w) => w.findAll('.snav-label').map((n) => n.text())

  it('is grouped by when a thing is needed, with nothing twice', async () => {
    const wrapper = await render(SidebarNav)
    expect(wrapper.findAll('.nav-group').map((n) => n.text())).toEqual(Object.values(mk.sidebar.groups))
    expect(new Set(labels(wrapper)).size).toBe(labels(wrapper).length)
    expect(labels(wrapper)).toContain(mk.sidebar.partner)
    expect(labels(wrapper)).toContain(mk.sidebar.shareInvitation)
  })

  it('shows approvals only when an agency works on the event', async () => {
    expect(labels(await render(SidebarNav))).not.toContain(mk.sidebar.approvals)
    agency.mockResolvedValue({ agencyName: 'Ivy' })
    expect(labels(await render(SidebarNav))).toContain(mk.sidebar.approvals)
  })

  it('follows the packages of the selected event, not those of the user', async () => {
    const wrapper = await render(SidebarNav)
    const plan = () => wrapper.find('.badge-gold')
    expect(plan().exists()).toBe(false)
    expect(wrapper.find('.upgrade').exists()).toBe(true)
    expect(labels(wrapper)).not.toContain(mk.sidebar.gallery)

    onboardingStore.eventId = 'e-2'
    await flushPromises()
    expect(plan().text()).toBe('Premium')
    expect(wrapper.find('.upgrade').exists()).toBe(false)
    expect(labels(wrapper)).toContain(mk.sidebar.gallery)
    expect(wrapper.text()).toContain('Свадба e-2')
    expect(wrapper.text()).not.toContain('Свадба e-1')

    // What the packages page reads after a payment shows here at once.
    onboardingStore.eventId = 'e-1'
    await flushPromises()
    expect(plan().exists()).toBe(false)
    setEventPackages('e-1', ['INV_PRO'])
    await flushPromises()
    expect(plan().text()).toBe('Pro')
  })

  it('offers no upgrade, and keeps the way to the gallery, when the packages cannot be read', async () => {
    onboardingStore.eventId = 'e-3'
    const wrapper = await render(SidebarNav)
    expect(wrapper.find('.upgrade').exists()).toBe(false)
    expect(labels(wrapper)).toContain(mk.sidebar.gallery)
  })

  it('does not offer Premium for a birthday, which has none', async () => {
    onboardingStore.eventId = 'e-4'
    const wrapper = await render(SidebarNav)
    expect(wrapper.text()).toContain('Свадба e-4')
    expect(wrapper.find('.upgrade').exists()).toBe(false)
  })

  it('keeps a gallery event to its two pages', async () => {
    onboardingStore.selectedCategory = 'GALLERY'
    const wrapper = await render(SidebarNav)
    expect(wrapper.findAll('.snav-label')).toHaveLength(2)
    expect(wrapper.find('.nav-group').exists()).toBe(false)
  })
})

describe('the setup checklist', () => {
  it('ticks what is true and offers the way to the rest', async () => {
    const wrapper = await render(SetupChecklist, { hasDesign: true, hasDate: true, guests: 0, published: false })
    expect(wrapper.get('[data-testid="setup-design"]').classes()).toContain('is-done')
    expect(wrapper.get('[data-testid="setup-guests"] a').attributes('href')).toBe('/mk/dashboard.guests')
    expect(wrapper.get('[data-testid="setup-publish"] a').attributes('href')).toBe('/mk/dashboard.packages')
    expect(wrapper.find('[data-testid="setup-share"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('2 од 4')
  })

  it('asks to share once published, and goes away after the first answer', async () => {
    const all = { hasDesign: true, hasDate: true, guests: 5, published: true }
    const wrapper = await render(SetupChecklist, { ...all, answers: 0 })
    expect(wrapper.find('[data-testid="setup-share"] a').exists()).toBe(true)
    await wrapper.setProps({ answers: 1 })
    expect(wrapper.find('[data-testid="setup-checklist"]').exists()).toBe(false)
  })
})

it('writes the invitation link into WhatsApp and Viber in one piece', async () => {
  const url = 'https://ivyevents.mk/mk/i/ana?x=1&y=2'
  const wrapper = await render(ShareApps, { url })
  for (const app of ['whatsapp', 'viber']) {
    const href = wrapper.get(`[data-testid="share-${app}"]`).attributes('href')
    expect(new URL(href).searchParams.get('text')).toBe(`${mk.invitationLinks.shareText}\n${url}`)
  }
})
