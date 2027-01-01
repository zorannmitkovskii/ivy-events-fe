import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import VendorProfilePage from '@/pages/VendorProfilePage.vue'
import en from '@/i18n/locales/en.json'

/** Asking a vendor from their directory page, with and without an account. */

const mocks = vi.hoisted(() => ({ sendPublicInquiry: vi.fn(), send: vi.fn(), signedIn: false }))

vi.mock('@/services/vendorWorkspace.service', () => ({
  vendorWorkspaceService: { sendPublicInquiry: mocks.sendPublicInquiry },
}))
vi.mock('@/services/inquiries.service', () => ({ inquiriesService: { send: mocks.send } }))
vi.mock('@/services/auth.service', () => ({ isAuthenticated: () => mocks.signedIn }))
vi.mock('@/services/vendorDirectory.service', () => ({
  vendorDirectoryService: {
    bySlug: vi.fn().mockResolvedValue({ data: { id: 'v-1', slug: 'studio', name: 'Studio', type: 'PHOTOGRAPHY', city: 'Skopje', values: {}, fields: [] } }),
    reviews: vi.fn().mockResolvedValue({ data: [] }),
    rating: vi.fn().mockResolvedValue({ data: null }),
    seo: vi.fn().mockResolvedValue({ data: null }),
  },
  vendorReviewService: {},
}))
vi.mock('@/services/publicCatalog.service', () => ({
  publicCatalogService: { vendorTypes: vi.fn().mockResolvedValue({ data: [] }), eventCategories: vi.fn().mockResolvedValue({ data: [] }) },
}))
vi.mock('vue-router', async () => ({
  ...(await vi.importActual('vue-router')),
  useRoute: () => ({ params: { lang: 'en', category: 'photography', slug: 'studio' }, query: {} }),
}))

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en } })

async function openForm() {
  const wrapper = mount(VendorProfilePage, {
    global: { plugins: [i18n], stubs: { RouterLink: { template: '<a><slot /></a>' } } },
  })
  await flushPromises()
  await wrapper.findAll('button').find((b) => b.text() === en.inquiry.contact).trigger('click')
  return wrapper
}

describe('an inquiry from the directory page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.signedIn = false
  })

  it('goes out without an account and says where it came from', async () => {
    mocks.sendPublicInquiry.mockResolvedValue({ data: { received: true } })
    const wrapper = await openForm()
    const inputs = wrapper.findAll('.public-inquiry input')
    await inputs[0].setValue('Ana')
    await inputs[1].setValue('ana@example.com')
    await wrapper.find('.public-inquiry input[type="date"]').setValue('2099-10-03')
    await wrapper.find('.public-inquiry input[maxlength="80"]').setValue('Ohrid')
    await wrapper.find('.public-inquiry textarea').setValue('A wedding for 80.')
    await wrapper.find('[data-testid="inquiry-consent"]').setValue(true)
    await wrapper.find('.public-inquiry form').trigger('submit')
    await flushPromises()

    expect(mocks.sendPublicInquiry).toHaveBeenCalledWith('studio', expect.objectContaining({ name: 'Ana', fromDirectory: true }))
    expect(mocks.send).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain(en.vendorWork.publicForm.thanks)
  })

  it('keeps the form with a thread for a signed-in client', async () => {
    mocks.signedIn = true
    const wrapper = await openForm()
    await wrapper.find('form.inquiry input').setValue('Ana')
    await wrapper.find('form.inquiry').trigger('submit')
    await flushPromises()

    expect(wrapper.find('.public-inquiry').exists()).toBe(false)
    expect(mocks.send).toHaveBeenCalledWith('v-1', expect.objectContaining({ organizerName: 'Ana' }))
  })
})
