import { describe, it, expect } from 'vitest'
import { needsHigherPackage, premiumUpgradeOffers } from '@/utils/premiumDesign'
import { publishFailureKind } from '@/utils/prePublishCheck'

describe('a premium design and the event\'s package', () => {
  it.each([
    ['satin-bow', [], true], ['satin-bow', ['INV_BASIC'], true], ['satin-bow', ['GALLERY_PREMIUM'], true],
    ['satin-bow', ['INV_PRO'], false], ['satin-bow', ['INV_BASIC', 'INV_PREMIUM'], false],
    ['lavender', ['INV_BASIC'], false], ['', undefined, false],
  ])('%s with %j needs a higher one: %s', (design, packages, needs) => {
    expect(needsHigherPackage(design, packages)).toBe(needs)
  })

  const sold = [
    { packageType: 'INV_BASIC', price: 2999, currency: 'MKD' },
    { packageType: 'INV_PRO', price: 5999, currentPrice: 4999, currency: 'MKD' },
    { packageType: 'INV_PREMIUM', price: 8999 },
  ]
  it('an event on the basic package pays only the difference', () => {
    expect(premiumUpgradeOffers({ packages: ['INV_BASIC'], upgradeCredits: { INV_PRO: 2999, INV_PREMIUM: 2999 } }, sold)).toEqual([
      { type: 'INV_PRO', amount: 2000, currency: 'MKD' }, { type: 'INV_PREMIUM', amount: 6000, currency: 'MKD' },
    ])
  })
  it('nothing to pay for an event that has a higher one, or none', () => {
    expect(premiumUpgradeOffers({ packages: ['INV_BASIC', 'INV_PRO'] }, sold)).toEqual([])
    expect(premiumUpgradeOffers({ packages: [] }, sold)).toEqual([])
    expect(premiumUpgradeOffers(null, null)).toEqual([])
  })
  it('the server\'s refusal has a kind of its own', () => {
    expect(publishFailureKind({ status: 422, errorCode: 'BR_DESIGN_NEEDS_HIGHER_PACKAGE' })).toBe('designNeedsPackage')
  })
})
