import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import mk from '@/i18n/locales/mk.json'

/** The agency's own vendors, next to the public directory (AG-83). */

const own = vi.hoisted(() => ({ partnerships: vi.fn(async () => []), list: vi.fn(), save: vi.fn(), favourite: vi.fn(), archive: vi.fn() }))
const search = vi.hoisted(() => vi.fn())
const roles = vi.hoisted(() => new Set())
const mine = vi.hoisted(() => vi.fn())
vi.mock('@/services/agencyVendors.service', () => ({ agencyVendorsService: own }))
vi.mock('@/services/vendorDirectory.service', () => ({ vendorDirectoryService: { search, cities: async () => ({ data: ['Скопје', 'Охрид'] }) } }))
vi.mock('@/services/agencyWorkspace.service', () => ({ agencyWorkspaceService: { vendors: async () => ({ data: { engagements: [] } }) } }))
vi.mock('@/services/publicCatalog.service', () => ({ publicCatalogService: { vendorTypes: async () => ({ data: [{ code: 'PHOTOGRAPHY' }, { code: 'DJ' }] }) } }))
vi.mock('@/services/privileges.service', () => ({ privilegesService: { mine } }))
vi.mock('@/services/auth.service', () => ({ hasRole: (role) => roles.has(role), getUserId: () => 'me' }))
vi.mock('vue-router', async () => ({ ...(await vi.importActual('vue-router')), useRoute: () => ({ params: { lang: 'mk' }, query: {} }) }))

const Page = (await import('@/pages/dashboard/AgencyVendorsPage.vue')).default
const { usePrivileges, __resetPrivileges } = await import('@/composables/usePrivileges')

const PETAR = { id: 'a', name: 'Фото Петар', type: 'PHOTOGRAPHY', city: 'Охрид', phone: '070 1', note: 'капар 30%', favourite: true, archived: false, vendorId: 'pub-1', profile: { name: 'Studio P', slug: 'studio-p', type: 'PHOTOGRAPHY' } }
const DJ = { id: 'b', name: 'DJ Ана', type: 'DJ', city: 'Скопје', favourite: false, archived: false, vendorId: null, profile: null }
const OLD = { id: 'c', name: 'Стар бенд', type: 'BAND', city: 'скопје', favourite: false, archived: true, vendorId: null, profile: null }

async function page() {
  const wrapper = mount(Page, { global: { plugins: [createI18n({ legacy: false, locale: 'mk', messages: { mk } })],
    stubs: { teleport: true, transition: true, RouterLink: { props: ['to'], template: '<a :data-slug="to.params?.slug"><slot /></a>' } } } })
  await flushPromises()
  return wrapper
}
const names = (wrapper) => wrapper.findAll('.own__what b').map((b) => b.text())

beforeEach(() => {
  vi.clearAllMocks()
  roles.clear()
  roles.add('AGENCY')
  __resetPrivileges()
  own.list.mockResolvedValue([PETAR, DJ, OLD])
  search.mockResolvedValue({ data: { content: [{ id: 'pub-1', name: 'Studio P', slug: 'studio-p', type: 'PHOTOGRAPHY' }, { id: 'pub-2', name: 'Нов ДЈ', slug: 'nov', type: 'DJ', city: 'Скопје' }] } })
})

describe('the list', () => {
  it('narrows by trade and city, and keeps archived ones out of the usual choice', async () => {
    const wrapper = await page()
    expect(names(wrapper)).toEqual(['Фото Петар', 'DJ Ана'])
    const [type, city, show] = wrapper.findAll('.own__filters select')
    expect(city.findAll('option')).toHaveLength(3)

    await type.setValue('DJ')
    expect(names(wrapper)).toEqual(['DJ Ана'])
    await type.setValue('')
    await city.setValue('Охрид')
    expect(names(wrapper)).toEqual(['Фото Петар'])
    await city.setValue('')
    await show.setValue('ARCHIVED')
    expect(names(wrapper)).toEqual(['Стар бенд'])
    await wrapper.findAll('.own__actions .own__link').at(-1).trigger('click')
    expect(own.archive).toHaveBeenCalledWith('c', false)
  })

  it('says it could not be read, not that it is empty', async () => {
    own.list.mockRejectedValue(new Error('offline'))
    const wrapper = await page()
    expect(wrapper.find('.own [role="alert"]').text()).toContain('не се вчитаа')
    expect(wrapper.text()).not.toContain('Уште немате свои')
  })

  it('is for the owner and who was given the vendors, not for every member', async () => {
    roles.clear()
    roles.add('AGENCY_MEMBER')
    mine.mockResolvedValue({ data: [{ type: 'AGENCY', owner: false, privileges: [] }] })
    await usePrivileges().load()
    expect((await page()).find('.own').exists()).toBe(false)
    expect(own.list).not.toHaveBeenCalled()

    __resetPrivileges()
    mine.mockResolvedValue({ data: [{ type: 'AGENCY', owner: false, privileges: ['agency:vendors'] }] })
    await usePrivileges().load()
    expect((await page()).find('.own').exists()).toBe(true)
  })
})

describe('from the public directory', () => {
  it('links a profile with what is public, and does not offer the one already there', async () => {
    own.save.mockResolvedValue({})
    const wrapper = await page()
    const cards = wrapper.findAll('.vcard')
    expect(cards[0].text()).toContain('Во вашиот список')
    await cards[1].find('button').trigger('click')
    await wrapper.find('#own-vendor-form input[type=tel]').setValue('071 2')
    await wrapper.find('#own-vendor-form').trigger('submit')
    await flushPromises()
    expect(own.save).toHaveBeenCalledWith(undefined, expect.objectContaining({ name: 'Нов ДЈ', type: 'DJ', city: 'Скопје', vendorId: 'pub-2', phone: '071 2' }))
  })

  it('asks the server for the chosen city', async () => {
    const wrapper = await page()
    await wrapper.findAll('.vendor-filters select')[1].setValue('Охрид')
    await flushPromises()
    expect(search).toHaveBeenLastCalledWith(expect.objectContaining({ city: 'Охрид' }))
  })
})
