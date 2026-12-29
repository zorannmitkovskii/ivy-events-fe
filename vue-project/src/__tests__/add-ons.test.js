import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import AddOnsPanel from '@/components/admin/AddOnsPanel.vue'
import AddOnOrdersPanel from '@/components/admin/AddOnOrdersPanel.vue'
import { addOnsService } from '@/services/addOns.service'
import { bringsGallery, carriersFor, offeredAddOns } from '@/utils/addOns'
import en from '@/i18n/locales/en.json'
import mk from '@/i18n/locales/mk.json'
import sq from '@/i18n/locales/sq.json'

vi.mock('@/services/addOns.service', () => ({
  addOnsService: { list: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn(), orders: vi.fn(), markDone: vi.fn() },
}))

const SPACE = { id: 's', kind: 'STORAGE', packages: ['INV_PRO', 'GALLERY_BASIC'], repeatable: true, feature: null }
const SCAN = { id: 'q', packages: ['INV_BASIC', 'INV_PRO'], repeatable: false, feature: 'ADVANCED_CHECKIN' }
const PRINT = { id: 'p', packages: ['INV_PRO'], repeatable: false, feature: null }
const ids = (list) => list.map((addOn) => addOn.id)

describe('what an event is offered', () => {
  it('needs a package the service goes with', () => {
    expect(offeredAddOns([SPACE, SCAN, PRINT], [], [])).toEqual([])
    expect(ids(offeredAddOns([SPACE, SCAN, PRINT], ['INV_BASIC'], []))).toEqual(['q'])
    expect(ids(offeredAddOns([SPACE, SCAN, PRINT], ['INV_PRO'], []))).toEqual(['s', 'q', 'p'])
    expect(ids(offeredAddOns([SPACE, SCAN, PRINT], ['INV_PRO'], [], false))).toEqual(['q', 'p'])
    expect(bringsGallery(['INV_PRO'], 'WEDDING')).toBe(false)
    expect(bringsGallery(['INV_PRO', 'GALLERY_BASIC'], 'WEDDING')).toBe(true)
    // V172: outside weddings only the highest package brings one.
    expect(bringsGallery(['INV_PRO'], 'BIRTHDAY')).toBe(false)
    expect(bringsGallery(['INV_PREMIUM'], 'BIRTHDAY')).toBe(true)
    expect(bringsGallery(['INV_PREMIUM'], 'WEDDING')).toBe(false)
  })

  it('sells a one-time service once and a repeatable one again', () => {
    const owned = [{ addOnId: 's' }, { addOnId: 'p' }]
    expect(ids(offeredAddOns([SPACE, SCAN, PRINT], ['INV_PRO', 'ADVANCED_CHECKIN'], owned))).toEqual(['s'])
  })

  it('offers space only with packages that have a gallery', () => {
    expect(carriersFor('STORAGE')).not.toContain('INV_BASIC')
    expect(carriersFor('MANUAL')).toContain('INV_BASIC')
  })
})

const mounted = (component) => mount(component, {
  global: {
    plugins: [createI18n({ legacy: false, locale: 'mk', messages: { en, mk, sq } })],
    stubs: { teleport: true, transition: true },
  },
})

describe('the administrator’s list', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    addOnsService.list.mockResolvedValue({ data: [] })
    addOnsService.create.mockResolvedValue({})
  })

  it('does not send a service nobody could buy, then sends it complete', async () => {
    const panel = mounted(AddOnsPanel)
    await flushPromises()
    await panel.get('[data-testid="add-on-new"]').trigger('click')
    const submit = () => panel.get('#add-on-form').trigger('submit')
    const error = () => panel.get('[data-testid="add-on-error"]').text()

    await submit()
    expect(error()).toBe(mk.adminAddOns.errors.name)
    await panel.get('[data-testid="add-on-name-mk"]').setValue('Печатени покани')
    await panel.get('[data-testid="add-on-active"]').setValue(true)
    await submit()
    expect(error()).toBe(mk.adminAddOns.errors.activePrice)
    expect(addOnsService.create).not.toHaveBeenCalled()

    await panel.get('[data-testid="add-on-price"]').setValue(1500)
    await panel.get('input[value="STORAGE"]').setValue(true)
    await submit()
    await flushPromises()
    expect(addOnsService.create).toHaveBeenCalledWith(expect.objectContaining({
      kind: 'STORAGE', storageGb: 2, feature: null, price: 1500, active: true, packages: carriersFor('STORAGE'),
    }))
    expect(panel.find('#add-on-form').exists()).toBe(false)
  })
})

describe('the work list', () => {
  it('finishes a service with a note and loads the list again', async () => {
    addOnsService.orders.mockResolvedValue({ data: { totalElements: 1, content: [
      { id: 'o1', name: 'Печатени покани', eventName: 'Ана и Марко', price: 1500, currency: 'MKD', paidAt: '2026-12-20T10:00:00' },
    ] } })
    addOnsService.markDone.mockResolvedValue(null)
    const panel = mounted(AddOnOrdersPanel)
    await flushPromises()

    await panel.get('[data-testid="order-done-o1"]').trigger('click')
    await panel.get('#order-note').setValue(' Испратени ')
    await panel.get('#order-form').trigger('submit')
    await flushPromises()

    expect(addOnsService.markDone).toHaveBeenCalledWith('o1', { done: true, note: 'Испратени' })
    expect(addOnsService.orders).toHaveBeenCalledTimes(2)
  })
})
