import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import i18n from '@/i18n'
import AgencyProfileForm from '@/components/agency/AgencyProfileForm.vue'
import OrderBuyer from '@/components/dashboard/packages/OrderBuyer.vue'

/** What is public and what is not, before it is saved (AG-47). */

const { get, put } = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn() }))
vi.mock('@/services/api', () => ({ api: { get, put } }))

const profile = (more) => ({ data: {
  shown: { name: 'Бршлен', email: null, phone: '070 111 222', address: null, city: 'Скопје' }, published: true,
  billing: { companyName: 'Бршлен ДООЕЛ', taxId: null, address: null, city: null, vatPayer: false }, billingSaved: false, ...more,
} })

let wrapper
const at = (id) => wrapper.find(`[data-testid="${id}"]`)
async function form(found = profile()) {
  get.mockResolvedValue(found)
  wrapper = mount(AgencyProfileForm, { global: { plugins: [i18n] } })
  await flushPromises()
}

beforeEach(() => {
  get.mockReset()
  put.mockReset()
  i18n.global.locale.value = 'mk'
})

describe('the business profile', () => {
  it('lists what everybody will see as it is typed, and never the billing', async () => {
    await form()
    await at('public-address').setValue('Македонија 5')
    await at('billing-contactPhone').setValue('070 999 888')
    expect(at('profile-seen').text()).toContain('Македонија 5')
    expect(at('profile-seen').text()).not.toContain('070 999 888')
    expect(at('profile-seen').text()).not.toContain('ДООЕЛ')
  })

  it('does not ask for the company when only the public part was changed', async () => {
    await form()
    put.mockResolvedValue(profile())
    await at('public-phone').setValue('071 000 000')
    await wrapper.trigger('submit')
    await flushPromises()
    const [path, sent] = put.mock.calls[0]
    expect(path).toBe('/crm/agency/profile')
    expect(sent.shown.phone).toBe('071 000 000')
    expect(sent.billing).toBeUndefined()
  })

  it('keeps everything as typed when saving fails, and marks the field', async () => {
    await form()
    await at('public-phone').setValue('071 000 000')
    await at('billing-taxId').setValue('12')
    put.mockRejectedValue(Object.assign(new Error('x'), { validationErrors: { taxId: 'thirteenDigits' } }))
    await wrapper.trigger('submit')
    await flushPromises()
    expect(at('billing-taxId').element.value).toBe('12')
    expect(at('public-phone').element.value).toBe('071 000 000')
    expect(at('billing-taxId').attributes('aria-invalid')).toBe('true')
    expect(wrapper.text()).toContain('Внесете 13 цифри.')
    expect(wrapper.find('[role="alert"]').exists()).toBe(true)
  })
})

describe('whom the order is made out to', () => {
  const shown = async (data) => {
    get.mockResolvedValue({ data })
    wrapper = mount(OrderBuyer, { props: { eventId: 'e1' }, global: { plugins: [i18n], stubs: { RouterLink: { template: '<a><slot /></a>' } } } })
    await flushPromises()
  }

  it('names the company for an agency, and nothing for a couple', async () => {
    await shown({ buyer: { companyName: 'Бршлен ДООЕЛ', taxId: '4030001234567', address: 'Ленинова 1', city: 'Скопје' }, mayEdit: true })
    expect(wrapper.text()).toContain('Бршлен ДООЕЛ')
    expect(wrapper.find('a').exists()).toBe(true)
    await shown(null)
    expect(at('order-buyer').exists()).toBe(false)
  })

  it('tells a member who can fill it in', async () => {
    await shown({ buyer: null, mayEdit: false })
    expect(wrapper.text()).toContain('сопственикот')
    expect(wrapper.find('a').exists()).toBe(false)
  })
})
