import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import i18n from '@/i18n'
import mk from '@/i18n/locales/mk.json'

/** The profile's button says whether it saves or publishes, and keeps the rest as it was (VS-09, VS-10). */

const m = vi.hoisted(() => ({ profile: vi.fn(), saveProfile: vi.fn() }))
vi.mock('@/services/vendorWorkspace.service', () => ({ vendorWorkspaceService: m, unwrap: (r) => r?.data ?? r ?? null }))
vi.mock('@/services/tags.service', () => ({ tagsService: { mine: async () => ({ data: [{ slug: 'foto' }] }), setMine: vi.fn(async (tags) => ({ data: tags.map((slug) => ({ slug })) })) } }))
vi.mock('@/composables/useVendorProfile', () => ({ useVendorProfile: () => ({ reset: vi.fn(), load: vi.fn() }) }))
vi.mock('@/composables/useVendorApplication', async () => {
  const { ref } = await import('vue')
  return { useVendorApplication: () => ({ application: ref(null), locked: ref(false), load: vi.fn() }) }
})
vi.mock('vue-router', () => ({ useRoute: () => ({ query: {} }) }))
const Page = (await import('@/pages/vendorDashboard/VendorProfilePage.vue')).default

const PROFILE = {
  name: 'Студио', tagline: 'Т', description: 'Старо', city: 'Скопје', serviceArea: 'МК', services: 'Фото, видео', delivery: '4 недели',
  availabilityMode: 'FREE_DATES', included: 'Албум', email: 'a@example.com', phone: '070123456', instagram: '', website: '',
  faq: [{ question: 'Кога?', answer: 'Веднаш' }], readiness: { percent: 50, steps: [] },
}
const stubs = { VendorServicesEditor: true, PageHead: true, ReadinessMeter: true, VendorTagPicker: true, RouterLink: { template: '<a><slot/></a>' } }

async function show(approvalStatus) {
  m.profile.mockResolvedValue({ data: { ...PROFILE, approvalStatus } })
  m.saveProfile.mockImplementation(async (sent) => ({ data: { ...PROFILE, ...sent, approvalStatus } }))
  const wrapper = mount(Page, { global: { plugins: [i18n], stubs } })
  await flushPromises()
  return wrapper
}

beforeEach(() => { i18n.global.locale.value = 'mk' })

describe('saving the vendor profile', () => {
  it.each([
    ['APPROVED', mk.vendorWork.profile.saveLive, mk.vendorWork.profile.saved],
    ['DRAFT', mk.vendorWork.profile.save, mk.vendorWork.profile.savedPrivate],
  ])('%s: the button and the message say who sees it', async (status, button, message) => {
    const wrapper = await show(status)
    expect(wrapper.get('button[type="submit"]').text()).toBe(button)
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.get('.saved').text()).toBe(message)
  })

  it('changes the description and nothing else', async () => {
    const wrapper = await show('APPROVED')
    await wrapper.get('textarea').setValue('Ново')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    const { readiness, ...before } = PROFILE
    expect(readiness).toBeDefined()
    expect(m.saveProfile).toHaveBeenCalledWith({ ...before, showEmail: true, showPhone: true, description: 'Ново' })
  })

  it('takes regions one by one, each once (VD-07)', async () => {
    const wrapper = await show('DRAFT')
    const input = wrapper.get('#vendor-regions')
    await input.setValue('Куманово, Тетово')
    await input.trigger('keydown', { key: 'Enter' })
    await input.setValue('куманово')
    await input.trigger('blur')
    await wrapper.get('[data-testid="regions"] button').trigger('click')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(m.saveProfile.mock.lastCall[0].serviceArea).toBe('Куманово, Тетово')
  })
})
