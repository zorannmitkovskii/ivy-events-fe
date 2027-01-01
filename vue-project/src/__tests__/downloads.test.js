import { expect, it, vi } from 'vitest'

/** `api.get` already hands over the body: asking it for `.data` once more downloaded nothing (found in VD-72). */
const file = new Blob(['x'])
vi.mock('@/services/api', async (real) => ({ ...(await real()), api: { get: vi.fn(async () => file) } }))

it('hands every downloaded file over as it came', async () => {
  const [{ vendorWorkspaceService }, { vendorNumbersService }, { vendorAvailabilityService }, { workOrdersService }] = await Promise.all([
    import('@/services/vendorWorkspace.service'), import('@/services/vendorNumbers.service'),
    import('@/services/vendorPortal.service'), import('@/services/workOrders.service')])
  expect(await vendorWorkspaceService.attachment('i', 'm')).toBe(file)
  expect(await vendorNumbersService.resultsFile('2027-01-01', '2027-02-01')).toBe(file)
  expect(await vendorAvailabilityService.file('2027-01-01', '2027-02-01')).toBe(file)
  expect(await workOrdersService.file('t', 'f')).toBe(file)
})
