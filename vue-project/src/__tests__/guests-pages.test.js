import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import mk from '@/i18n/locales/mk.json'
import sq from '@/i18n/locales/sq.json'
import en from '@/i18n/locales/en.json'

/**
 * The guest list by pages (IVA-12.4): households whole, filters on the
 * server and in the address, totals of the whole event, and the same screen
 * on a server that has no paged endpoint yet.
 */

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), del: vi.fn() }))
const replace = vi.hoisted(() => vi.fn(async () => {}))
const route = vi.hoisted(() => ({ params: { lang: 'mk' }, query: {} }))

vi.mock('@/services/api', () => ({ api, default: {}, scheduleProactiveRefresh: vi.fn() }))
vi.mock('vue-router', async () => ({
  ...(await vi.importActual('vue-router')),
  useRoute: () => route,
  useRouter: () => ({ push: vi.fn(), replace }),
}))

const { guestsSource } = await import('@/services/pagedSources')
const { onboardingStore } = await import('@/store/onboarding.store')
const GuestsPage = (await import('@/pages/dashboard/GuestsPage.vue')).default
const RemindModal = (await import('@/components/dashboard/guests/RemindModal.vue')).default

const PAGE = '/guests/page/households'
const person = (id, over = {}) => ({ id, name: `Гостин ${id}`, inviteStatus: 'INVITED', tableNumber: null, ...over })
const member = (id, key, over = {}) => person(id, { householdKey: key, householdName: `Семејство ${key}`, ...over })
const refusal = (status) => Object.assign(new Error(`HTTP ${status}`), { status })

enableAutoUnmount(afterEach)

beforeEach(() => {
  vi.clearAllMocks()
  api.get.mockReset()
  route.query = {}
  onboardingStore.eventId = 'ev-1'
})

afterEach(() => {
  vi.useRealTimers()
  onboardingStore.eventId = ''
})

describe('the source on a server without the endpoint', () => {
  const FAMILY = [
    member('a', 'p', { name: 'Ана', inviteStatus: 'CONFIRMED', tableNumber: 't1', email: 'ana@x.mk' }),
    person('b', { name: 'Борис', inviteStatus: 'DECLINED' }),
    member('c', 'p', { name: 'Марко' }),
    person('d', { name: 'Дарко', inviteStatus: null }),
  ]
  const source = () => {
    api.get.mockImplementation(async (url) => {
      if (url === PAGE) throw refusal(404)
      return FAMILY
    })
    return guestsSource()
  }
  const ids = (page) => page.content.map((guest) => guest.id)

  it('counts a household as one entry and never splits it', async () => {
    const guests = source()
    const first = await guests.load({ eventId: 'ev-1', page: 0, size: 1 })
    expect(ids(first)).toEqual(['a', 'c'])
    expect(first).toMatchObject({ totalElements: 4, totalEntries: 3, totalPages: 3 })
    expect(first.totals).toEqual({ total: 4, confirmed: 1, pending: 2, declined: 1 })
    expect(ids(await guests.load({ eventId: 'ev-1', page: 1, size: 1 }))).toEqual(['b'])
    // The whole list was read once, the endpoint asked for once.
    expect(api.get).toHaveBeenCalledTimes(2)
  })

  it('brings the family of one member who matches, whichever filter it was', async () => {
    const guests = source()
    for (const filter of [{ q: 'МАРКО' }, { q: 'ana@' }, { tableId: 't1' }, { status: 'CONFIRMED' }]) {
      const page = await guests.load({ eventId: 'ev-1', ...filter })
      expect(ids(page)).toEqual(['a', 'c'])
      expect(page).toMatchObject({ matches: 1, totalElements: 2 })
      expect(page.totals.total).toBe(4)
    }
    expect(ids(await guests.load({ eventId: 'ev-1', status: 'PENDING,INVITED' }))).toEqual(['a', 'c', 'd'])
    expect(ids(await guests.load({ eventId: 'ev-1', tableId: 'none', status: 'DECLINED' }))).toEqual(['b'])
  })
})

describe('the page', () => {
  /** 120 entries, the 50th a family of three: 122 guests. */
  const ENTRIES = Array.from({ length: 120 }, (_, i) => (i === 49
    ? ['x', 'y', 'z'].map((id) => member(id, 'fam'))
    : [person(String(i))]))
  const TOTALS = { total: 122, confirmed: 40, pending: 70, declined: 12 }

  function serve({ entries = ENTRIES, totals = TOTALS } = {}) {
    api.get.mockImplementation(async (url, { params } = {}) => {
      if (url === PAGE) {
        const rows = entries.slice(params.page * params.size, (params.page + 1) * params.size).flat()
        return { success: true, data: {
          content: rows, page: params.page, size: params.size, totalElements: entries.flat().length,
          totalEntries: entries.length, matches: entries.length, totalPages: Math.ceil(entries.length / params.size), totals,
        } }
      }
      if (url === '/guests') return ENTRIES.flat()
      if (url.startsWith('/event-tables')) return [{ id: 't1', title: 'Маса 1', maxGuest: 10, assignedGuests: 2 }]
      if (url.endsWith('/guest-links')) return { success: true, data: [] }
      return { success: true, data: null }
    })
  }

  async function open(locale = 'mk') {
    const i18n = createI18n({ legacy: false, locale, messages: { mk, sq, en }, missingWarn: false, fallbackWarn: false })
    const wrapper = mount(GuestsPage, {
      global: { plugins: [i18n], stubs: { teleport: true, RouterLink: true, PageHeader: true } },
    })
    await flushPromises()
    return wrapper
  }

  const find = (wrapper, id) => wrapper.find(`[data-testid="${id}"]`)
  const asked = () => api.get.mock.calls.filter(([url]) => url === PAGE).map(([, options]) => options.params)
  const people = (wrapper) => wrapper.findComponent({ name: 'GuestsTable' }).props('rows')

  it('shows the first page with the totals of the whole event, and the rest on demand', async () => {
    serve()
    const wrapper = await open()

    expect(asked()).toEqual([{ eventId: 'ev-1', page: 0, size: 50 }])
    expect(people(wrapper)).toHaveLength(52)
    expect(wrapper.findAll('.sc-value').map((value) => value.text())).toEqual(['122', '40', '70', '12'])
    expect(find(wrapper, 'guests-shown').text()).toBe('Прикажани 52 од 122 гости')

    await find(wrapper, 'guests-more').trigger('click')
    await flushPromises()
    await find(wrapper, 'guests-more').trigger('click')
    await flushPromises()
    expect(people(wrapper)).toHaveLength(122)
    expect(find(wrapper, 'guests-more').exists()).toBe(false)
  })

  it('filters on the server, from the first page, and keeps the filter in the address', async () => {
    vi.useFakeTimers()
    serve()
    route.query = { keep: 'me' }
    const wrapper = await open()
    await find(wrapper, 'guests-more').trigger('click')
    await flushPromises()

    const [rsvp, table] = wrapper.findAll('.filter-select')
    await rsvp.setValue('pending')
    await flushPromises()
    expect(asked().at(-1)).toMatchObject({ status: 'PENDING,INVITED', page: 0 })
    expect(replace).toHaveBeenLastCalledWith({ query: { keep: 'me', rsvp: 'pending' } })
    expect(people(wrapper)).toHaveLength(52)

    await table.setValue('unassigned')
    await flushPromises()
    expect(asked().at(-1)).toMatchObject({ tableId: 'none' })

    const before = asked().length
    await wrapper.find('.filter-input').setValue('Ан')
    await wrapper.find('.filter-input').setValue('Ана')
    expect(asked()).toHaveLength(before)
    await vi.advanceTimersByTimeAsync(300)
    expect(asked()).toHaveLength(before + 1)
    expect(asked().at(-1)).toMatchObject({ q: 'Ана', status: 'PENDING,INVITED', tableId: 'none' })
    expect(replace).toHaveBeenLastCalledWith({ query: { keep: 'me', q: 'Ана', rsvp: 'pending', table: 'unassigned' } })
    expect(find(wrapper, 'guests-matches').exists()).toBe(true)
  })

  it('opens with the filters of the address, and drops a table the event does not have', async () => {
    serve()
    route.query = { q: 'Ана', rsvp: 'confirmed', table: 'gone' }
    const wrapper = await open()
    expect(asked()[0]).toMatchObject({ q: 'Ана', status: 'CONFIRMED', tableId: 'gone' })
    expect(asked().at(-1)).toEqual({ eventId: 'ev-1', q: 'Ана', status: 'CONFIRMED', page: 0, size: 50 })
    expect(wrapper.find('.filter-input').element.value).toBe('Ана')
  })

  it('no match is not an empty list: the actions and the totals stay, and the filters can be cleared', async () => {
    serve({ entries: [] })
    route.query = { rsvp: 'declined' }
    const wrapper = await open()
    expect(find(wrapper, 'guests-no-match').exists()).toBe(true)
    expect(find(wrapper, 'guests-empty').exists()).toBe(false)
    expect(find(wrapper, 'guests-remind').exists()).toBe(true)
    expect(wrapper.find('.sc-value').text()).toBe('122')

    await find(wrapper, 'guests-clear-filters').trigger('click')
    await flushPromises()
    expect(asked().at(-1)).toEqual({ eventId: 'ev-1', page: 0, size: 50 })
    expect(replace).toHaveBeenLastCalledWith({ query: {} })
  })

  it('after a change reads the pages already on screen again, not only the first', async () => {
    serve()
    api.put.mockResolvedValue({})
    const wrapper = await open()
    await find(wrapper, 'guests-more').trigger('click')
    await flushPromises()
    const before = asked().length

    wrapper.findComponent({ name: 'GuestsTable' }).vm.$emit('changeStatus', { guestId: '1', status: 'confirmed' })
    await flushPromises()
    expect(asked().slice(before).map((params) => params.page)).toEqual([0, 1])
    expect(people(wrapper)).toHaveLength(102)
  })

  it('a slow answer to an older filter does not replace the newer one', async () => {
    serve()
    const wrapper = await open()
    let late
    const normal = api.get.getMockImplementation()
    api.get.mockImplementation((url, options) => (url === PAGE && options.params.status === 'CONFIRMED'
      ? new Promise((resolve) => { late = () => resolve({ data: { content: [person('old')], page: 0, size: 50, totalElements: 1, totalPages: 1, totals: TOTALS } }) })
      : normal(url, options)))
    const rsvp = wrapper.findAll('.filter-select')[0]
    await rsvp.setValue('confirmed')
    await rsvp.setValue('declined')
    await flushPromises()
    late()
    await flushPromises()
    expect(people(wrapper)).toHaveLength(52)
  })

  it('a failed "show more" keeps what is on screen and says why', async () => {
    serve()
    const wrapper = await open()
    api.get.mockRejectedValue(refusal(403))
    await find(wrapper, 'guests-more').trigger('click')
    await flushPromises()
    expect(people(wrapper)).toHaveLength(52)
    expect(wrapper.find('.list-error[role="alert"]').text()).not.toBe('')
  })

  it('a reminder is for everybody, not for the page on screen', async () => {
    serve()
    const wrapper = await open()
    await find(wrapper, 'guests-remind').trigger('click')
    await flushPromises()
    expect(api.get).toHaveBeenCalledWith('/guests', { params: { eventId: 'ev-1', tableId: 'all' } })
    expect(wrapper.findComponent(RemindModal).props('guests')).toHaveLength(122)
    expect(wrapper.findComponent(RemindModal).props('open')).toBe(true)
  })

  it('has its texts in all three languages', async () => {
    for (const messages of [mk, sq, en]) {
      expect(messages.guests.shownOf).toMatch(/\{shown}.*\{total}/)
      expect(messages.guests.matches).toContain('{n}')
      expect(messages.guests.clearFilters).toBeTruthy()
    }
  })
})
