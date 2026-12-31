import { beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import i18n from '@/i18n'
import VendorDirectoryCard from '@/components/vendor/VendorDirectoryCard.vue'
import { lastVendorSearch, rememberVendorScroll, rememberVendorSearch } from '@/composables/useVendorSearch'

/** What a card in the directory says, and coming back to the same place (VD-11). */

const card = (vendor) => mount(VendorDirectoryCard, {
  props: { vendor: { id: 'v', slug: 's', name: 'Студио', type: 'PHOTOGRAPHY', city: 'Скопје', ...vendor } },
  global: { plugins: [i18n], stubs: { RouterLink: { template: '<a><slot/></a>' } } },
})

beforeEach(() => { sessionStorage.clear(); i18n.global.locale.value = 'mk' })

describe('a vendor in the directory', () => {
  it('names the service, its public price and the other regions', () => {
    const wrapper = card({ serviceArea: 'Скопје, Куманово', service: { name: 'Венчавка', basis: 'HOUR', price: 50, currency: 'EUR' } })
    expect(wrapper.get('[data-testid="card-service"]').text()).toMatch(/Венчавка.*50.*по час/s)
    expect(wrapper.get('[data-testid="card-regions"]').text()).toBe('Работи и во: Куманово')
  })

  it('says nothing about what it does not know', () => {
    const wrapper = card({})
    expect(wrapper.find('[data-testid="card-service"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="card-regions"]').exists()).toBe(false)
  })
})

it('keeps the filters when only the place on the list is remembered', () => {
  rememberVendorSearch({ city: 'Скопје', event: 'e-1' })
  rememberVendorScroll(640)
  expect(lastVendorSearch()).toEqual({ filters: { city: 'Скопје' }, scroll: 640, eventId: 'e-1' })
})
