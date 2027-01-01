import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import VendorProfilePage from '@/pages/VendorProfilePage.vue'
import en from '@/i18n/locales/en.json'
import { ApiError } from '@/services/apiError'

/** TD-12: a public profile hidden for an unpaid plan, and the founder badge. */

const mocks = vi.hoisted(() => ({ bySlug: vi.fn() }))

vi.mock('@/services/vendorWorkspace.service', () => ({ vendorWorkspaceService: { sendPublicInquiry: vi.fn() } }))
vi.mock('@/services/inquiries.service', () => ({ inquiriesService: { send: vi.fn() } }))
vi.mock('@/services/auth.service', () => ({ isAuthenticated: () => false }))
vi.mock('@/services/vendorDirectory.service', () => ({
  vendorDirectoryService: {
    bySlug: mocks.bySlug,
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
const vendor = (extra) => ({ id: 'v-1', slug: 'studio', name: 'Studio', type: 'PHOTOGRAPHY', city: 'Skopje', values: {}, fields: [], ...extra })

async function open() {
  const wrapper = mount(VendorProfilePage, { global: { plugins: [i18n], stubs: { RouterLink: { template: '<a><slot /></a>' } } } })
  await flushPromises()
  return wrapper
}

describe('the public profile and the plan', () => {
  beforeEach(() => { mocks.bySlug.mockReset() })

  it('says "not available right now" for a hidden profile', async () => {
    const gone = new ApiError({ errorCode: 'VENDOR_UNAVAILABLE', status: 410, detail: 'Gone' })
    mocks.bySlug.mockImplementation(() => Promise.reject(gone))
    const wrapper = await open()
    expect(wrapper.get('[data-testid="vendor-unavailable"]').text()).toBe(en.vendorPlan.unavailable)
  })

  it('shows the founder badge only for founders', async () => {
    mocks.bySlug.mockResolvedValue({ data: vendor({ founder: true }) })
    expect((await open()).find('[data-testid="founder-badge"]').exists()).toBe(true)
    mocks.bySlug.mockResolvedValue({ data: vendor({ founder: false }) })
    expect((await open()).find('[data-testid="founder-badge"]').exists()).toBe(false)
  })
})
