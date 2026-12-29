import { beforeEach, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import i18n from '@/i18n'

const forEvent = vi.hoisted(() => vi.fn())
vi.mock('@/services/addOns.service', () => ({ addOnsService: { forEvent } }))
vi.mock('@/services/media.service', () => ({ mediaService: { list: vi.fn(async () => ({ content: [], last: true })) } }))
// The user has a gallery, bought for another event.
vi.mock('@/services/auth.service', () => ({ getPackages: () => ['GALLERY_BASIC'], hasRole: () => false, isAuthenticated: () => true }))
vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} })

const { onboardingStore } = await import('@/store/onboarding.store')
const { setEventPackages } = await import('@/store/eventPackages.store')
const GalleryPage = (await import('@/pages/dashboard/GalleryPage.vue')).default
const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { template: '<i/>' } }] })

let wrapper
async function locked() {
  wrapper = mount(GalleryPage, { global: { plugins: [i18n, router], stubs: { teleport: true } } })
  await flushPromises()
  return wrapper.find('.no-access-card').exists()
}

beforeEach(() => {
  onboardingStore.eventId = 'e-1'
  onboardingStore.selectedCategory = 'WEDDING'
  setEventPackages('', undefined)
})

it('is locked by what this event has, not by what the user bought for another', async () => {
  forEvent.mockResolvedValue({ data: { packages: ['INV_PREMIUM'] } })
  expect(await locked()).toBe(true)
  forEvent.mockResolvedValue({ data: { packages: ['INV_PRO', 'GALLERY_PREMIUM'] } })
  expect(await locked()).toBe(false)
})

it('follows the server: the same package has a gallery at one event and not at another', async () => {
  forEvent.mockResolvedValue({ data: { packages: ['INV_PRO'], hasGallery: true } })
  expect(await locked()).toBe(false)
  forEvent.mockResolvedValue({ data: { packages: ['INV_PRO'], hasGallery: false } })
  expect(await locked()).toBe(true)
})

it('is not locked for a gallery event, nor when the packages cannot be read', async () => {
  forEvent.mockRejectedValue(new Error('offline'))
  expect(await locked()).toBe(false)
  forEvent.mockResolvedValue({ data: { packages: [] } })
  onboardingStore.selectedCategory = 'GALLERY'
  expect(await locked()).toBe(false)
})

it('says how much of the space is used, by the server\'s count', async () => {
  const GB = 1024 ** 3
  forEvent.mockResolvedValue({ data: { packages: ['INV_PREMIUM'], hasGallery: true, galleryUsage: { usedBytes: 2.4 * GB, limitBytes: 5 * GB } } })
  await locked()
  expect(wrapper.get('[data-testid=gallery-usage]').text()).toMatch(/2[.,]4.*5 GB/)
  forEvent.mockResolvedValue({ data: { packages: ['INV_PRO'], hasGallery: false, galleryUsage: null } })
  await locked()
  expect(wrapper.find('[data-testid=gallery-usage]').exists()).toBe(false)
})
