import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import en from '@/i18n/locales/en.json'
import { confirmState, settleConfirm } from '@/composables/useConfirm'
import UserDirectory from '@/components/users/UserDirectory.vue'

/** What an administrator's bulk and agency actions may touch, and what they say first (AD-03). */

const svc = vi.hoisted(() => ({
  getAdminUsersPage: vi.fn(), getAdminUser: vi.fn(), createAdminUser: vi.fn(),
  updateAdminUser: vi.fn(), deleteUser: vi.fn(), getAllAgencies: vi.fn(),
}))
const registry = vi.hoisted(() => ({ page: vi.fn(), list: vi.fn(), suspend: vi.fn(async () => ({})), reactivate: vi.fn(async () => ({})) }))
vi.mock('@/services/userService', () => svc)
vi.mock('@/services/events.service', () => ({ eventsService: { getAll: () => Promise.resolve([]) } }))
vi.mock('@/services/agencyRegistry.service', () => ({ agencyRegistryService: registry, unwrap: (r) => r?.data ?? r }))
vi.mock('@/pages/adminDashboard/AdminOrganizersPage.vue', () => ({ default: { template: '<div />' } }))
vi.mock('vue-router', async () => ({
  ...(await vi.importActual('vue-router')),
  useRoute: () => ({ params: { lang: 'en' }, query: { status: 'ALL' } }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(async () => {}) }),
}))
const AdminAgenciesPage = (await import('@/pages/adminDashboard/AdminAgenciesPage.vue')).default

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en } })
const person = (id, role) => ({ id, firstName: id, lastName: 'X', email: `${id}@x.mk`, roles: [role] })
let wrapper
afterEach(() => { settleConfirm(false); wrapper?.unmount() })
beforeEach(() => { vi.clearAllMocks() })

describe('a mixed selection of accounts', () => {
  beforeEach(() => svc.getAdminUsersPage.mockResolvedValue({
    items: [person('boss', 'ADMIN'), person('ana', 'USER'), person('eva', 'VENDOR')], nextFirst: 3, hasMore: false,
  }))
  async function open() {
    wrapper = mount(UserDirectory, { props: { title: 'Users', roleOptions: ['ADMIN', 'USER'] }, global: { plugins: [i18n] } })
    await flushPromises()
    await wrapper.get('thead input[type="checkbox"]').trigger('change')
  }

  it('never includes the administrator, and cancelling deletes nobody', async () => {
    await open()
    expect(wrapper.get('tbody input[type="checkbox"]').attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('2 selected')

    wrapper.get('[data-testid="bulk-delete"]').trigger('click')
    await flushPromises()
    expect(confirmState.message).toContain('Delete 2 users: ana X, eva X?')
    expect(confirmState.message).toContain('permanently')
    expect(confirmState.message).not.toContain('boss')
    settleConfirm(false)
    await flushPromises()
    expect(svc.deleteUser).not.toHaveBeenCalled()
  })

  it('says who was refused and why, and keeps them listed', async () => {
    svc.deleteUser.mockImplementation(async (id) => { if (id === 'eva') throw new Error('last owner') })
    await open()
    wrapper.get('[data-testid="bulk-delete"]').trigger('click')
    await flushPromises()
    settleConfirm(true)
    await flushPromises()

    expect(svc.deleteUser.mock.calls.map(([id]) => id)).toEqual(['ana', 'eva'])
    expect(wrapper.get('[role="alert"]').text()).toContain('eva X')
    expect(wrapper.text()).toContain('1 selected')
    expect(wrapper.findAll('tbody tr')).toHaveLength(2)
  })
})

describe('one of two agencies', () => {
  const agency = (id, status) => ({ id, name: `Agency ${id}`, status, members: 3, openEvents: 5, ownerEmail: 'o@x.mk', createdAt: '2026-12-20T20:00:00' })
  async function open(status) {
    const items = [agency('a1', status), agency('a2', 'ACTIVE')]
    registry.page.mockResolvedValue({ data: { content: items, totalElements: 2, totalPages: 1, counts: { pending: 0, active: 1, suspended: 1, rejected: 0 } } })
    wrapper = mount(AdminAgenciesPage, { global: { plugins: [i18n] } })
    await flushPromises()
  }
  const press = (text) => wrapper.findAll('tbody tr')[0].findAll('button').find((b) => b.text() === text).trigger('click')

  it('suspending names it and what it does; cancelling changes nothing', async () => {
    await open('ACTIVE')
    await press('Suspend')
    expect(wrapper.get('.dialog h3').text()).toContain('Agency a1')
    expect(wrapper.get('[data-testid="decision-hint"]').text()).toContain('3 accounts of this agency only')
    await wrapper.findAll('.dialog-footer button')[0].trigger('click')
    expect(registry.suspend).not.toHaveBeenCalled()

    await press('Suspend')
    await wrapper.get('.dialog').trigger('submit')
    await flushPromises()
    expect(registry.suspend.mock.calls.map(([id]) => id)).toEqual(['a1'])
  })

  it('activating asks first', async () => {
    await open('SUSPENDED')
    press('Reactivate')
    await flushPromises()
    expect(confirmState.message).toContain('Agency a1')
    settleConfirm(false)
    await flushPromises()
    expect(registry.reactivate).not.toHaveBeenCalled()

    press('Reactivate')
    await flushPromises()
    settleConfirm(true)
    await flushPromises()
    expect(registry.reactivate).toHaveBeenCalledWith('a1')
  })
})
