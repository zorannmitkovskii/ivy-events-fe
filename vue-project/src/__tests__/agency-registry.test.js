import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import mk from '@/i18n/locales/mk.json'

/**
 * Agencies as a business: the administrator's registry, the owner's banner
 * while the application waits, and the task deadline the board reads.
 */

const registry = vi.hoisted(() => ({
  agencyRegistryService: {
    // A server before IVA-12 has no paged registry: these tests run on the old list.
    page: vi.fn(async () => { throw Object.assign(new Error('HTTP 404'), { status: 404 }) }),
    list: vi.fn(),
    approve: vi.fn(async () => ({ success: true })),
    reject: vi.fn(async () => ({ success: true })),
    suspend: vi.fn(async () => ({ success: true })),
    reactivate: vi.fn(async () => ({ success: true })),
    update: vi.fn(async () => ({ success: true })),
    mine: vi.fn(),
  },
  sendStashedApplication: vi.fn(async () => null),
  unwrap: (r) => (r && typeof r === 'object' && 'success' in r ? r.data ?? null : r ?? null),
}))
const auth = vi.hoisted(() => ({
  isAuthenticated: vi.fn(() => true),
  hasRole: vi.fn(() => false),
  refreshAccessToken: vi.fn(async () => ({})),
}))
const push = vi.hoisted(() => vi.fn())

vi.mock('@/services/agencyRegistry.service', () => registry)
vi.mock('@/services/auth.service', () => auth)
vi.mock('@/pages/adminDashboard/AdminOrganizersPage.vue', () => ({ default: { template: '<div class="people" />' } }))
vi.mock('vue-router', async () => ({
  ...(await vi.importActual('vue-router')),
  useRoute: () => ({ params: { lang: 'mk' }, query: {} }),
  useRouter: () => ({ push, replace: vi.fn(async () => {}) }),
}))

const AdminAgenciesPage = (await import('@/pages/adminDashboard/AdminAgenciesPage.vue')).default
const AgencyApplicationBanner = (await import('@/components/agency/AgencyApplicationBanner.vue')).default
const { fromApi, toApi } = await import('@/composables/useTasks')

const i18n = createI18n({ legacy: false, locale: 'mk', messages: { mk }, missingWarn: false, fallbackWarn: false })

const pendingRow = (over = {}) => ({
  id: 'a1', name: 'Бела Свадба', country: 'MK', city: 'Скопје', phone: '070123456',
  ownerEmail: 'nada@agencija.mk', ownerName: 'Нада Н', status: 'PENDING', members: 0, openEvents: 0,
  ownerVerified: true, createdAt: '2026-12-20T20:00:00', ...over,
})

function listOf(items, counts = { pending: items.length, active: 0, suspended: 0, rejected: 0 }) {
  return { success: true, data: { items, counts } }
}

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  auth.hasRole.mockReturnValue(false)
})

describe('the administrator\'s agency registry', () => {
  it('opens on the applications waiting and approves one', async () => {
    registry.agencyRegistryService.list.mockResolvedValue(listOf([pendingRow()]))
    const wrapper = mount(AdminAgenciesPage, { global: { plugins: [i18n] } })
    await flushPromises()

    expect(registry.agencyRegistryService.list).toHaveBeenCalledWith('PENDING')
    expect(wrapper.text()).toContain('Бела Свадба')

    await wrapper.find('[data-testid="approve"]').trigger('click')
    await flushPromises()

    expect(registry.agencyRegistryService.approve).toHaveBeenCalledWith('a1')
    expect(wrapper.text()).toContain('е одобрена')
  })

  it('does not offer approval before the owner has confirmed their email', async () => {
    registry.agencyRegistryService.list.mockResolvedValue(listOf([pendingRow({ ownerVerified: false })]))
    const wrapper = mount(AdminAgenciesPage, { global: { plugins: [i18n] } })
    await flushPromises()

    expect(wrapper.find('[data-testid="approve"]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-testid="unverified"]').exists()).toBe(true)
  })

  it('sends the reason with a rejection', async () => {
    registry.agencyRegistryService.list.mockResolvedValue(listOf([pendingRow()]))
    const wrapper = mount(AdminAgenciesPage, { global: { plugins: [i18n] } })
    await flushPromises()

    const reject = wrapper.findAll('.td-actions button').find((b) => b.text() === 'Одбиј')
    await reject.trigger('click')
    await wrapper.find('[data-testid="decision-reason"]').setValue('Нема веб-страница')
    await wrapper.find('[data-testid="decision-confirm"]').trigger('submit')
    await flushPromises()

    expect(registry.agencyRegistryService.reject).toHaveBeenCalledWith('a1', 'Нема веб-страница')
  })

  it('moves to the active agencies when nothing is waiting', async () => {
    registry.agencyRegistryService.list
      .mockResolvedValueOnce(listOf([], { pending: 0, active: 2, suspended: 0, rejected: 0 }))
      .mockResolvedValueOnce(listOf([pendingRow({ status: 'ACTIVE', members: 3, openEvents: 5 })],
        { pending: 0, active: 1, suspended: 0, rejected: 0 }))
    const wrapper = mount(AdminAgenciesPage, { global: { plugins: [i18n] } })
    await flushPromises()

    expect(registry.agencyRegistryService.list).toHaveBeenLastCalledWith('ACTIVE')
    expect(wrapper.find('[data-testid="tab-ACTIVE"]').attributes('aria-selected')).toBe('true')
  })
})

describe('the owner\'s banner', () => {
  it('says the application is being reviewed', async () => {
    registry.agencyRegistryService.mine.mockResolvedValue({ success: true, data: { id: 'a1', name: 'Бела Свадба', status: 'PENDING' } })
    const wrapper = mount(AgencyApplicationBanner, { global: { plugins: [i18n] } })
    await flushPromises()

    expect(registry.sendStashedApplication).toHaveBeenCalled()
    expect(wrapper.text()).toContain('е во проверка')
  })

  it('opens the agency once approved, after fetching the new role', async () => {
    registry.agencyRegistryService.mine.mockResolvedValue({ success: true, data: { id: 'a1', name: 'Бела Свадба', status: 'ACTIVE' } })
    const wrapper = mount(AgencyApplicationBanner, { global: { plugins: [i18n] } })
    await flushPromises()

    auth.hasRole.mockImplementation((role) => role === 'AGENCY')
    await wrapper.find('button').trigger('click')
    await flushPromises()

    expect(auth.refreshAccessToken).toHaveBeenCalled()
    expect(push).toHaveBeenCalledWith('/mk/agency/dashboard')
  })

  it('shows nothing to somebody with no application', async () => {
    registry.agencyRegistryService.mine.mockResolvedValue({ success: true, data: null })
    const wrapper = mount(AgencyApplicationBanner, { global: { plugins: [i18n] } })
    await flushPromises()

    expect(wrapper.find('[data-testid="agency-application-banner"]').exists()).toBe(false)
  })
})

describe('a task\'s deadline between the API and the board', () => {
  it('reads the API\'s `date` as the board\'s dueDate', () => {
    expect(fromApi({ id: 1, date: '2027-03-12T12:00:00' })).toMatchObject({ dueDate: '2027-03-12T12:00:00', dueTime: '' })
    expect(fromApi({ id: 1, date: '2027-03-12T18:30:00' }).dueTime).toBe('18:30')
    expect(fromApi({ id: 1, date: null }).dueDate).toBeNull()
  })

  it('sends the modal\'s date and time as the API\'s `date`', () => {
    expect(toApi({ title: 'Одело', dueDate: '2027-03-12', dueTime: '' })).toEqual({ title: 'Одело', date: '2027-03-12T12:00:00' })
    expect(toApi({ title: 'Одело', dueDate: '2027-03-12', dueTime: '18:30' }).date).toBe('2027-03-12T18:30:00')
    expect(toApi({ title: 'Одело', dueDate: '' }).date).toBeNull()
  })
})
