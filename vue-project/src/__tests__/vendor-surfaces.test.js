import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import VendorSurfacesPanel from '@/components/admin/VendorSurfacesPanel.vue'
import { usePublicContent } from '@/composables/usePublicContent'
import en from '@/i18n/locales/en.json'

/** The two switches of the vendor side (VD-31). */
const mocks = vi.hoisted(() => ({ state: vi.fn(), set: vi.fn() }))
vi.mock('@/services/vendorSurfaces.service', () => ({ vendorSurfacesService: mocks }))
vi.mock('@/services/vendorDirectory.service', () => ({ vendorDirectoryService: { search: vi.fn() } }))
vi.mock('@/services/content.service', () => ({ contentService: { published: vi.fn() } }))

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en } })

describe('vendor switches', () => {
  it('turns one and leaves the box as the server has it when refused', async () => {
    mocks.state.mockResolvedValue({ directory: true, intake: true })
    mocks.set.mockResolvedValueOnce({ directory: false, intake: true }).mockRejectedValueOnce(new Error('no'))
    const panel = mount(VendorSurfacesPanel, { global: { plugins: [i18n] } })
    await flushPromises()
    await panel.find('[data-testid="surface-directory"]').setValue(false)
    await flushPromises()
    expect(mocks.set).toHaveBeenCalledWith('DIRECTORY', false)
    await panel.find('[data-testid="surface-intake"]').setValue(false)
    await flushPromises()
    expect(panel.find('[data-testid="surface-intake"]').element.checked).toBe(true)
    expect(panel.find('[role="alert"]').exists()).toBe(true)
  })

  it('stays open when the server does not answer', async () => {
    const { has, loadSurfaces } = usePublicContent()
    mocks.state.mockRejectedValueOnce(new Error('down'))
    await loadSurfaces()
    expect(has.intake).toBe(true)
    mocks.state.mockResolvedValueOnce({ directory: true, intake: false })
    await loadSurfaces()
    expect(has.intake).toBe(false)
  })
})
