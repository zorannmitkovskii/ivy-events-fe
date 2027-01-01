import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import mk from '@/i18n/locales/mk.json'

/**
 * Lists a page at a time (IVA-12.4).
 *
 * <p>The long lists ask the server's `…/page` endpoints. The frontend and the
 * server go live minutes apart, so each of them also has to work against a
 * server that does not have the endpoint yet: the old whole list, paged here.
 */

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), del: vi.fn() }))
const replace = vi.hoisted(() => vi.fn(async () => {}))
const route = vi.hoisted(() => ({ params: { lang: 'mk' }, query: {} }))

vi.mock('@/services/api', () => ({ api, default: {}, scheduleProactiveRefresh: vi.fn() }))
vi.mock('@/pages/adminDashboard/AdminOrganizersPage.vue', () => ({ default: { template: '<div class="people" />' } }))
vi.mock('vue-router', async () => ({
  ...(await vi.importActual('vue-router')),
  useRoute: () => route,
  useRouter: () => ({ push: vi.fn(), replace }),
}))

const { createPagedSource, pageOfList, unwrapPage, isMissingEndpoint, shouldFallBack } = await import('@/services/pagedList')
const { eventsService } = await import('@/services/events.service')
const { agencyRegistryService } = await import('@/services/agencyRegistry.service')
const { vendorWorkspaceService } = await import('@/services/vendorWorkspace.service')
const { notificationsService } = await import('@/services/notifications.service')
const { adminEventsSource, vendorInboxSource } = await import('@/services/pagedSources')
const AdminAgenciesPage = (await import('@/pages/adminDashboard/AdminAgenciesPage.vue')).default

const refusal = (status) => Object.assign(new Error(`HTTP ${status}`), { status })
const envelope = (content, over = {}) => ({
  success: true,
  data: { content, page: 0, size: 50, totalElements: content.length, totalPages: content.length ? 1 : 0, ...over },
})

beforeEach(() => {
  sessionStorage.clear()
  vi.clearAllMocks()
  api.get.mockReset()
  route.query = {}
})

describe('the page helpers', () => {
  it('reads a page out of an ApiResponse, and nothing out of an old list', () => {
    expect(unwrapPage(envelope([{ id: 1 }], { totalElements: 7, totalPages: 4, size: 2 })))
      .toMatchObject({ content: [{ id: 1 }], page: 0, size: 2, totalElements: 7, totalPages: 4 })
    expect(unwrapPage([{ id: 1 }])).toBeNull()
    expect(unwrapPage({ success: true, data: null })).toBeNull()
    expect(unwrapPage({ success: true, data: { items: [] } })).toBeNull()
  })

  it('cuts a page out of a whole list in the same shape', () => {
    const rows = Array.from({ length: 25 }, (_, i) => i)
    expect(pageOfList(rows, 2, 10)).toEqual({ content: [20, 21, 22, 23, 24], page: 2, size: 10, totalElements: 25, totalPages: 3 })
    // A page past the end is the last one, not an empty screen.
    expect(pageOfList(rows, 9, 10).page).toBe(2)
    expect(pageOfList([], 0, 10)).toMatchObject({ content: [], totalElements: 0, totalPages: 0 })
  })

  it('tells a missing endpoint from a refusal', () => {
    expect(isMissingEndpoint(refusal(404))).toBe(true)
    expect(isMissingEndpoint(refusal(500))).toBe(false)
    expect(shouldFallBack(refusal(500))).toBe(true)
    expect(shouldFallBack(refusal(401))).toBe(false)
    expect(shouldFallBack(refusal(403))).toBe(false)
    expect(shouldFallBack(new Error('Network error'))).toBe(false)
  })
})

describe('a list that pages on the server when it can', () => {
  const rows = [{ id: 'a', kind: 'x' }, { id: 'b', kind: 'y' }, { id: 'c', kind: 'x' }]

  function source(fetchPage, fetchAll = vi.fn(async () => rows)) {
    return {
      fetchAll,
      list: createPagedSource({
        fetchPage,
        fetchAll,
        narrow: (all, { kind }) => (kind ? all.filter((row) => row.kind === kind) : all),
      }),
    }
  }

  it('uses the server page and never asks for the whole list', async () => {
    const { list, fetchAll } = source(vi.fn(async () => envelope([rows[0]], { totalElements: 3, totalPages: 3, size: 1 })))

    const found = await list.load({ page: 0, size: 1 })

    expect(found).toMatchObject({ content: [rows[0]], totalElements: 3, totalPages: 3, legacy: false })
    expect(fetchAll).not.toHaveBeenCalled()
  })

  it('falls back to the whole list on 404, filters and pages it here, and stops asking for pages', async () => {
    const fetchPage = vi.fn(async () => { throw refusal(404) })
    const { list, fetchAll } = source(fetchPage)

    const first = await list.load({ kind: 'x', page: 0, size: 1 })
    const second = await list.load({ kind: 'x', page: 1, size: 1 })

    expect(first).toMatchObject({ content: [rows[0]], totalElements: 2, totalPages: 2, legacy: true })
    expect(second.content).toEqual([rows[2]])
    expect(fetchPage).toHaveBeenCalledTimes(1)
    // Held between pages; asked again only after something changed.
    expect(fetchAll).toHaveBeenCalledTimes(1)
    list.invalidate()
    await list.load({ page: 0, size: 10 })
    expect(fetchAll).toHaveBeenCalledTimes(2)
  })

  it('treats an answer that is not a page as a server without the endpoint', async () => {
    const { list } = source(vi.fn(async () => ({ success: true, data: null })))

    expect(await list.load({ page: 0, size: 10 })).toMatchObject({ totalElements: 3, legacy: true })
  })

  it('tries the paged endpoint again after a server failure', async () => {
    const fetchPage = vi.fn()
      .mockRejectedValueOnce(refusal(500))
      .mockResolvedValueOnce(envelope(rows))
    const { list } = source(fetchPage)

    expect((await list.load({ page: 0 })).legacy).toBe(true)
    expect((await list.load({ page: 0 })).legacy).toBe(false)
  })

  it('does not hide a refusal behind the old list', async () => {
    const { list, fetchAll } = source(vi.fn(async () => { throw refusal(403) }))

    await expect(list.load({ page: 0 })).rejects.toMatchObject({ status: 403 })
    expect(fetchAll).not.toHaveBeenCalled()
  })
})

describe('the paged calls', () => {
  it('asks for the administrator\'s events without the empty filters', async () => {
    api.get.mockResolvedValue(envelope([]))

    await eventsService.adminPage({ q: 'Ана', status: '', categoryType: 'WEDDINGS', page: 2, size: 10, sort: 'name,asc' })

    expect(api.get).toHaveBeenCalledWith('/events/page',
      { params: { q: 'Ана', categoryType: 'WEDDINGS', page: 2, size: 10, sort: 'name,asc' } })
  })

  it('asks for the agency registry, the vendor inbox and the bell by page', async () => {
    api.get.mockResolvedValue(envelope([]))

    await agencyRegistryService.page({ status: 'ACTIVE', q: '', page: 1, size: 20 })
    await vendorWorkspaceService.inboxPage({ workflow: 'NEW', source: '', q: 'ana', page: 0, size: 30 })
    await notificationsService.page('ev-1', 3, 20)

    expect(api.get).toHaveBeenNthCalledWith(1, '/admin/agencies/registry/page', { params: { status: 'ACTIVE', page: 1, size: 20 } })
    expect(api.get).toHaveBeenNthCalledWith(2, '/vendor-portal/inbox/page', { params: { workflow: 'NEW', q: 'ana', page: 0, size: 30 } })
    expect(api.get).toHaveBeenNthCalledWith(3, '/notifications/page', { params: { eventId: 'ev-1', page: 3, size: 20 } })
  })

  it('pages the administrator\'s events here on a server that only has the whole list', async () => {
    const all = [
      { id: '1', name: 'Свадба Ана', categoryType: 'WEDDINGS', status: 'ACTIVE' },
      { id: '2', name: 'Роденден', categoryType: 'BIRTHDAYS', status: 'DRAFT' },
      { id: '3', name: 'Свадба Вера', categoryType: 'WEDDINGS', status: 'DRAFT' },
    ]
    api.get.mockImplementation(async (path) => {
      // What the old server says to "/events/page": the event called "page" does not exist.
      if (path === '/events/page') throw refusal(400)
      return all
    })

    const found = await adminEventsSource().load({ q: 'свадба', categoryType: 'WEDDINGS', page: 0, size: 1 })

    expect(found).toMatchObject({ content: [all[0]], totalElements: 2, totalPages: 2, legacy: true })
  })

  it('asks the old inbox again when its filters change, since that list filters on the server', async () => {
    api.get.mockImplementation(async (path, config) => {
      if (path === '/vendor-portal/inbox/page') throw refusal(404)
      return { success: true, data: [{ id: config.params.workflow || 'any' }] }
    })
    const inbox = vendorInboxSource()

    expect((await inbox.load({ workflow: '', page: 0, size: 30 })).content).toEqual([{ id: 'any' }])
    expect((await inbox.load({ workflow: 'NEW', page: 0, size: 30 })).content).toEqual([{ id: 'NEW' }])
  })
})

describe('the event bell\'s list', () => {
  const note = (id) => ({ id, type: 'RSVP_RESPONSE', guestName: `Гостин ${id}`, isRead: true })

  async function freshStore() {
    vi.resetModules()
    return import('@/store/notification.store')
  }

  it('loads a page, says there is more, and adds the next page under it', async () => {
    const store = await freshStore()
    api.get.mockImplementation(async (path, { params }) => envelope(
      params.page === 0 ? [note('1'), note('2')] : [note('2'), note('3')],
      { page: params.page, size: 2, totalElements: 3, totalPages: 2 }))

    await store.fetchNotifications('ev-1')
    expect(store.notificationStore.notifications.map((n) => n.id)).toEqual(['1', '2'])
    expect(store.notificationStore.hasMore).toBe(true)

    await store.fetchMoreNotifications('ev-1')
    // A row seen on both pages (a new reply arrived in between) is shown once.
    expect(store.notificationStore.notifications.map((n) => n.id)).toEqual(['1', '2', '3'])
    expect(store.notificationStore.hasMore).toBe(false)
    expect(api.get).toHaveBeenLastCalledWith('/notifications/page', { params: { eventId: 'ev-1', page: 1, size: 20 } })
  })

  it('shows the whole list on a server without the paged endpoint', async () => {
    const store = await freshStore()
    api.get.mockImplementation(async (path) => {
      if (path === '/notifications/page') throw refusal(404)
      return [note('1'), note('2')]
    })

    await store.fetchNotifications('ev-1')
    await store.fetchNotifications('ev-1')

    expect(store.notificationStore.notifications).toHaveLength(2)
    expect(store.notificationStore.hasMore).toBe(false)
    expect(api.get.mock.calls.filter(([path]) => path === '/notifications/page')).toHaveLength(1)
  })
})

describe('the administrator\'s agency registry, a page at a time', () => {
  const i18n = createI18n({ legacy: false, locale: 'mk', messages: { mk }, missingWarn: false, fallbackWarn: false })
  const agency = (n, over = {}) => ({
    id: `a${n}`, name: `Агенција ${n}`, country: 'MK', city: 'Скопје', ownerEmail: `sopstvenik${n}@agencija.mk`,
    ownerName: `Сопственик ${n}`, status: 'ACTIVE', members: 2, openEvents: 1, ownerVerified: true,
    createdAt: '2026-12-20T20:00:00', ...over,
  })
  const COUNTS = { pending: 0, active: 45, suspended: 1, rejected: 2 }

  /** The server: 45 active agencies, twenty to a page. */
  function pagedServer() {
    api.get.mockImplementation(async (path, { params }) => {
      expect(path).toBe('/admin/agencies/registry/page')
      const page = params.page ?? 0
      const first = page * params.size
      const content = Array.from({ length: Math.max(0, Math.min(params.size, 45 - first)) }, (_, i) => agency(first + i + 1))
      return { success: true, data: { content, page, size: params.size, totalElements: 45, totalPages: 3, counts: COUNTS } }
    })
  }

  const render = () => mount(AdminAgenciesPage, { global: { plugins: [i18n] } })
  const lastParams = () => api.get.mock.calls.at(-1)[1].params

  afterEach(() => vi.useRealTimers())

  it('opens the tab, the search and the page the address names', async () => {
    pagedServer()
    route.query = { status: 'ACTIVE', q: 'агенција', page: '2' }

    const wrapper = render()
    await flushPromises()

    expect(lastParams()).toEqual({ status: 'ACTIVE', q: 'агенција', page: 1, size: 20 })
    expect(wrapper.text()).toContain('Агенција 21')
    expect(wrapper.text()).not.toContain('Агенција 20 ')
    expect(wrapper.find('[data-testid="tab-ACTIVE"]').text()).toContain('45')
    expect(wrapper.find('.pager-range').text()).toContain('21')
    expect(wrapper.find('.pager-range').text()).toContain('45')
  })

  it('asks the server for the next page and writes it to the address', async () => {
    pagedServer()
    route.query = { status: 'ACTIVE' }
    const wrapper = render()
    await flushPromises()
    expect(wrapper.text()).toContain('Агенција 1')

    await wrapper.findAll('.pg-btn').at(-1).trigger('click')
    await flushPromises()

    expect(lastParams()).toMatchObject({ status: 'ACTIVE', page: 1, size: 20 })
    expect(replace).toHaveBeenLastCalledWith({ query: { status: 'ACTIVE', page: '2' } })
    expect(wrapper.text()).toContain('Агенција 40')
  })

  it('searches on the server, from the first page, once the typing stops', async () => {
    vi.useFakeTimers()
    pagedServer()
    route.query = { status: 'ACTIVE', page: '3' }
    const wrapper = render()
    await flushPromises()
    const before = api.get.mock.calls.length

    await wrapper.find('input').setValue('бела')
    expect(api.get.mock.calls.length).toBe(before)
    await vi.advanceTimersByTimeAsync(350)
    await flushPromises()

    expect(lastParams()).toEqual({ status: 'ACTIVE', q: 'бела', page: 0, size: 20 })
    expect(replace).toHaveBeenLastCalledWith({ query: { status: 'ACTIVE' } })
    expect(JSON.stringify(sessionStorage)).toContain('бела')
  })

  it('says so when nothing matches', async () => {
    api.get.mockResolvedValue({ success: true, data: { content: [], page: 0, size: 20, totalElements: 0, totalPages: 0, counts: COUNTS } })
    route.query = { status: 'SUSPENDED' }

    const wrapper = render()
    await flushPromises()

    expect(wrapper.text()).toContain(mk.adminAgencies.empty.SUSPENDED)
    expect(wrapper.find('.list-pager').exists()).toBe(false)
  })

  it('works against a server without the paged registry: the old list, paged and searched here', async () => {
    const everyone = Array.from({ length: 25 }, (_, i) => agency(i + 1))
    api.get.mockImplementation(async (path, config) => {
      if (path === '/admin/agencies/registry/page') throw refusal(404)
      expect(path).toBe('/admin/agencies/registry')
      expect(config.params).toEqual({ status: 'ACTIVE' })
      return { success: true, data: { items: everyone, counts: { ...COUNTS, active: 25 } } }
    })
    route.query = { status: 'ACTIVE', page: '2' }

    const wrapper = render()
    await flushPromises()

    expect(wrapper.text()).toContain('Агенција 21')
    expect(wrapper.text()).toContain('Агенција 25')
    expect(wrapper.find('[data-testid="tab-ACTIVE"]').text()).toContain('25')
    expect(api.get.mock.calls.filter(([path]) => path === '/admin/agencies/registry/page')).toHaveLength(1)
  })
})
