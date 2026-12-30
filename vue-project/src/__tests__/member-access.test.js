import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import en from '@/i18n/locales/en.json'

/** Seeing, changing, exporting and approving are separate permissions (AG-52). */

const api = vi.hoisted(() => ({ access: vi.fn(), mine: vi.fn(), pipeline: vi.fn() }))
const roles = vi.hoisted(() => new Set())
vi.mock('@/services/privileges.service', () => ({ privilegesService: api }))
vi.mock('@/services/crm.service', () => ({
  crmService: { pipeline: api.pipeline, agencySettings: () => Promise.resolve({ data: null }), connectableEvents: () => Promise.resolve({ data: [] }) },
}))
vi.mock('@/services/auth.service', async () => ({
  ...(await vi.importActual('@/services/auth.service')),
  hasRole: (role) => roles.has(role),
}))

const MemberAccessMatrix = (await import('@/components/agency/MemberAccessMatrix.vue')).default
const AgencyPipelinePage = (await import('@/pages/dashboard/AgencyPipelinePage.vue')).default
const GuestsToolbar = (await import('@/components/dashboard/guests/GuestsToolbar.vue')).default
const { usePrivileges, __resetPrivileges } = await import('@/composables/usePrivileges')

const global = () => ({
  plugins: [createI18n({ legacy: false, locale: 'en', messages: { en } })],
  stubs: { AgencyInvitesPanel: true, RouterLink: true },
})
const cell = (level, source, privilege = null, events = 0, of = 0) => ({ level, source, privilege, events, of })

beforeEach(() => {
  vi.clearAllMocks()
  roles.clear()
  __resetPrivileges()
})

describe('what a member may really do', () => {
  it('names the source of every permission and on how many events it holds', async () => {
    api.access.mockResolvedValue({ data: { owner: false, rows: [
      { area: 'CLIENTS', view: cell('ALL', 'PRIVILEGE', 'agency:crm'), edit: cell('NONE', 'PRIVILEGE', 'agency:crm-edit'), export: null, approve: null },
      { area: 'BUDGET', view: cell('SOME', 'EVENTS', null, 1, 2), edit: cell('NONE', 'EVENTS', null, 0, 2), export: null, approve: null },
    ], events: [{ id: 'e1', name: 'Ana and Marko', leads: true }, { id: 'e2', name: 'Prom', leads: false }] } })
    const wrapper = mount(MemberAccessMatrix, { props: { userId: 'u-1' }, global: global() })
    await flushPromises()

    expect(api.access).toHaveBeenCalledWith('u-1')
    const rows = wrapper.findAll('tbody tr').map((row) => row.text())
    expect(rows[0]).toContain('From the permission “Clients: view”')
    expect(rows[1]).toContain('On 1 of 2 events')
    expect(rows[1]).toContain('From their assigned events')
    expect(wrapper.text()).toContain('Ana and Marko (lead organizer), Prom')
  })

  it('says so when they did not load, and tries again', async () => {
    api.access.mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ data: { owner: false, rows: [], events: [] } })
    const wrapper = mount(MemberAccessMatrix, { props: { userId: 'u-1' }, global: global() })
    await flushPromises()
    expect(wrapper.find('[role="alert"]').exists()).toBe(true)

    await wrapper.find('.mam__retry').trigger('click')
    await flushPromises()
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Not assigned to any event')
  })
})

describe('the clients page for a member', () => {
  async function page(...privileges) {
    roles.add('AGENCY_MEMBER')
    api.mine.mockResolvedValue({ data: [{ type: 'AGENCY', owner: false, privileges }] })
    api.pipeline.mockResolvedValue({ data: [{ id: 'l-1', name: 'Wedding', stage: 'PROPOSAL' }] })
    await usePrivileges().load()
    const wrapper = mount(AgencyPipelinePage, { global: global() })
    await flushPromises()
    return wrapper
  }

  it('only shows the clients without the right to change them', async () => {
    const wrapper = await page('agency:crm')
    expect(wrapper.text()).toContain('Wedding')
    expect(wrapper.find('.lead-actions').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('New inquiry')
    expect(wrapper.find('[data-testid="clients-read-only"]').exists()).toBe(true)
  })

  it('offers winning to who may change clients; a new event for it only to who may start one (AG-40)', async () => {
    const without = await page('agency:crm', 'agency:crm-edit')
    expect(without.find('.lead-actions').exists()).toBe(true)
    expect(without.findAll('.lead-actions button')).toHaveLength(2)
    const kinds = async (wrapper) => {
      await wrapper.findAll('.lead-actions button')[0].trigger('click')
      await flushPromises()
      const found = [...document.querySelectorAll('input[name="nae-kind"]')].map((input) => input.value)
      wrapper.unmount()
      return found
    }
    expect(await kinds(without)).toEqual(['EXISTING'])

    __resetPrivileges()
    const withEvents = await page('agency:crm', 'agency:crm-edit', 'agency:events-create')
    expect(await kinds(withEvents)).toEqual(['PLAN', 'INVITE', 'EXISTING'])
  })
})

it('the guest list keeps its export away from who may not take it', () => {
  const toolbar = (canExport) => mount(GuestsToolbar, { props: { modelValue: { q: '', rsvp: 'all', table: 'all' }, hasGuests: true, canExport }, global: global() })
  expect(toolbar(true).find('[data-testid="guests-export"]').exists()).toBe(true)
  expect(toolbar(false).find('[data-testid="guests-export"]').exists()).toBe(false)
})
