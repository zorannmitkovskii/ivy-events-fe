import { beforeEach, describe, expect, it, vi } from 'vitest'

const post = vi.hoisted(() => vi.fn(() => Promise.resolve()))
vi.mock('@/services/api', () => ({ api: { post } }))

/** VD-75: each visit is told once, with its source, and our own tries are not visitors. */
describe('vendor reach', () => {
  let reach
  beforeEach(async () => {
    vi.resetModules()
    post.mockClear()
    window.history.replaceState({}, '', '/mk/vendors/photography/eho')
    reach = await import('@/services/vendorReach.service')
  })

  it('knows the list of vendors from an address of its own', () => {
    expect(reach.cameFrom()).toBe('DIRECT')
    window.history.replaceState({ back: '/mk/vendors?type=PHOTOGRAPHY' }, '')
    expect(reach.cameFrom()).toBe('DIRECTORY')
    window.history.replaceState({ back: '/mk/vendors/photography' }, '')
    expect(reach.cameFrom()).toBe('DIRECTORY')
    window.history.replaceState({ back: '/mk/vendors/photography/other' }, '')
    expect(reach.cameFrom()).toBe('DIRECT')
  })

  it('tells once and survives a refusal', () => {
    post.mockRejectedValueOnce(new Error('away'))
    reach.tellSeen('eho', 'VIEW', 'DIRECT')
    reach.tellSeen('eho', 'VIEW', 'DIRECT')
    reach.tellSeen('eho', 'FORM', 'DIRECT')
    expect(post.mock.calls).toEqual([
      ['/public/vendors/eho/seen', { what: 'VIEW', cameFrom: 'DIRECT' }],
      ['/public/vendors/eho/seen', { what: 'FORM', cameFrom: 'DIRECT' }],
    ])
  })

  it('leaves our own tries out', async () => {
    vi.resetModules()
    window.history.replaceState({}, '', '/mk/vendors/photography/eho?utm_source=test')
    reach = await import('@/services/vendorReach.service')
    reach.tellSeen('eho', 'VIEW', 'DIRECT')
    expect(post).not.toHaveBeenCalled()
  })
})
