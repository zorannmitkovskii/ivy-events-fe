import { beforeEach, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import en from '@/i18n/locales/en.json'
import RsvpForm from '@/components/invitations/shared/RsvpForm.vue'
import { setEventPackages } from '@/store/eventPackages.store'

/** What a wedding's Basic package does not have: an address of one's own choice, and meals on the form. */

const api = vi.hoisted(() => ({ get: vi.fn(), availability: vi.fn(), save: vi.fn() }))
vi.mock('@/services/eventAddress.service', () => ({ eventAddressService: api }))
const EventAddressSection = (await import('@/components/dashboard/settings/EventAddressSection.vue')).default

const global = { plugins: [createI18n({ legacy: false, locale: 'en', messages: { en } })], stubs: { RouterLink: true } }
beforeEach(() => { vi.clearAllMocks(); setEventPackages('', undefined) })

async function address(held) {
  api.get.mockResolvedValue(held)
  api.availability.mockResolvedValue({ label: 'ana-marko', available: true })
  const wrapper = mount(EventAddressSection, { props: { eventId: 'e1' }, global })
  await flushPromises()
  return wrapper
}

it('keeps the address the invitation was given, which can only be switched off and on', async () => {
  setEventPackages('e1', ['INV_BASIC'], { hasInvitationExtras: false })
  const wrapper = await address({ label: 'ana-marko', enabled: true, url: 'https://ana-marko.ivyevents.mk/' })
  expect(wrapper.find('[data-testid="address-locked"]').exists()).toBe(true)
  expect(wrapper.find('.addr-input').attributes('readonly')).toBeDefined()

  api.save.mockResolvedValue({ label: 'ana-marko', enabled: false })
  await wrapper.find('input[type="checkbox"]').setValue(false)
  await wrapper.find('.addr-save').trigger('click')
  expect(api.save).toHaveBeenCalledWith('e1', 'ana-marko', false)
})

it('has nothing to save before the invitation is given one', async () => {
  setEventPackages('e1', ['INV_BASIC'], { hasInvitationExtras: false })
  const wrapper = await address({ label: null, suggestion: 'ana-marko' })
  expect(wrapper.find('.addr-save').attributes('disabled')).toBeDefined()
})

it('is open with a larger package, and while it is not known', async () => {
  for (const has of [{ hasInvitationExtras: true }, {}]) {
    setEventPackages('e1', ['INV_PRO'], has)
    const wrapper = await address({ label: null, suggestion: 'ana-marko' })
    expect(wrapper.find('[data-testid="address-locked"]').exists()).toBe(false)
    expect(wrapper.find('.addr-input').attributes('readonly')).toBeUndefined()
  }
})

it('asks for meals and allergies only where the package has them', async () => {
  for (const asksMeals of [true, false]) {
    const wrapper = mount(RsvpForm, { props: { send: vi.fn(), asksMeals }, global })
    await wrapper.find('input[value="accept"]').setValue(true)
    expect(wrapper.text().includes(en.invitation.allergiesLabel)).toBe(asksMeals)
    expect(wrapper.text().includes(en.invitation.dietaryPreference)).toBe(asksMeals)
  }
})
