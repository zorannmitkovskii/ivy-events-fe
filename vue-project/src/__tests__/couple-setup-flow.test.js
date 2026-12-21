import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import i18n from '@/i18n'
import mk from '@/i18n/locales/mk.json'

const auth = vi.hoisted(() => ({ roles: [], packages: [] }))
const agency = vi.hoisted(() => vi.fn())
vi.mock('@/services/auth.service', () => ({
  getFullName: () => 'Ана Стојанова', logout: vi.fn(), getPackages: () => auth.packages, hasRole: (r) => auth.roles.includes(r), isAuthenticated: () => true,
}))
vi.mock('@/services/events.service', () => ({ eventsService: { getById: vi.fn(async () => ({ name: 'Свадба', status: 'DRAFT' })) } }))
vi.mock('@/services/guests.service', () => ({ guestsService: { getStatusCounts: vi.fn(async () => ({ awaitingReply: 3 })) } }))
vi.mock('@/services/agencyInvite.service', () => ({ agencyInviteService: { eventAgency: agency } }))
vi.mock('@/composables/useWorkspaceEvents', async () => {
  const { ref } = await import('vue')
  return { default: () => ({ rows: ref([]), pinnedEvents: ref([]), load: vi.fn() }) }
})

const { onboardingStore } = await import('@/store/onboarding.store')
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
  auth.packages = []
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
