import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import i18n from '@/i18n'
import mk from '@/i18n/locales/mk.json'

/** "Become a vendor" opened by somebody who already is one (VS-08). */

const m = vi.hoisted(() => ({ roles: [], load: vi.fn(), replace: vi.fn(), start: vi.fn(), clear: vi.fn() }))
vi.mock('@/services/auth.service', () => ({ hasRole: (role) => m.roles.includes(role) }))
vi.mock('@/router/landing', () => ({ homeForCurrentUser: () => '/mk/dashboard/events/overview' }))
vi.mock('@/composables/useVendorProfile', () => ({ useVendorProfile: () => ({ load: m.load }) }))
vi.mock('@/services/vendorOnboarding.service', () => ({
  clearVendorDraft: m.clear, startVendor: m.start, vendorBasicsComplete: () => true, pendingVendorDraft: () => null,
  emptyVendorBasics: () => ({ name: 'Фото Ана', type: 'PHOTOGRAPHY', city: 'Скопје', phone: '070123456' }),
}))
vi.mock('vue-router', () => ({ useRoute: () => ({ params: { lang: 'mk' }, query: {} }), useRouter: () => ({ replace: m.replace, push: vi.fn() }) }))
const Page = (await import('@/pages/BecomeVendorPage.vue')).default

const stubs = {
  AuthShell: { template: '<div><slot/></div>' }, BusinessIntro: true, VendorBasicsFields: true,
  ButtonMain: { props: ['label'], template: '<button>{{ label }}</button>' },
}
const show = () => mount(Page, { global: { plugins: [i18n], stubs } })

beforeEach(() => {
  i18n.global.locale.value = 'mk'
  m.roles = []
  for (const fn of [m.load, m.replace, m.start, m.clear]) fn.mockReset().mockResolvedValue(undefined)
})

describe('become a vendor', () => {
  it.each(['VENDOR', 'VENDOR_MEMBER'])('takes a %s to the profile they have, without showing the form', async (role) => {
    m.roles = [role]
    m.load.mockResolvedValue({ id: 'v-1' })
    const wrapper = show()
    expect(wrapper.find('form').exists()).toBe(false)
    await flushPromises()
    expect(m.replace).toHaveBeenCalledWith('/mk/vendor/home')
    expect(m.clear).toHaveBeenCalled()
    expect(wrapper.find('form').exists()).toBe(false)
  })

  it('does not take a failed look for "no profile", and looks again', async () => {
    m.roles = ['VENDOR']
    m.load.mockRejectedValueOnce(new Error('down')).mockResolvedValue({ id: 'v-1' })
    const wrapper = show()
    await flushPromises()
    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.text()).toContain(mk.vendorJoin.checkFailed)
    await wrapper.get('button').trigger('click')
    await flushPromises()
    expect(m.replace).toHaveBeenCalledWith('/mk/vendor/home')
  })

  it('sends one start for two clicks, and keeps the form when it fails', async () => {
    let refuse
    m.start.mockImplementation(() => new Promise((_, reject) => { refuse = reject }))
    const wrapper = show()
    await wrapper.get('form').trigger('submit')
    await wrapper.get('form').trigger('submit')
    expect(m.start).toHaveBeenCalledTimes(1)
    refuse(new Error('down'))
    await flushPromises()
    expect(wrapper.get('[data-testid="become-vendor-error"]').text()).not.toBe('')
    expect(wrapper.find('form').exists()).toBe(true)
    expect(m.clear).not.toHaveBeenCalled()
  })
})
