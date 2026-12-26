import { describe, expect, it } from 'vitest'
import { coversPackage, upgradeCredit } from '@/utils/upgradeCredit'

describe('what a package the event has includes', () => {
  it('is itself and the lower ones of its family, never the other family', () => {
    expect(coversPackage('INV_PRO', 'INV_BASIC')).toBe(true)
    expect(coversPackage('INV_PRO', 'INV_PRO')).toBe(true)
    expect(coversPackage('INV_PRO', 'INV_PREMIUM')).toBe(false)
    expect(coversPackage('GALLERY_PREMIUM', 'GALLERY_BASIC')).toBe(true)
    expect(coversPackage('INV_PREMIUM', 'GALLERY_BASIC')).toBe(false)
    expect(coversPackage('ADVANCED_CHECKIN', 'INV_BASIC')).toBe(false)
  })
})

describe('what an upgrade takes off the price', () => {
  const credits = { INV_PRO: 2999, INV_PREMIUM: 2999, GALLERY_PREMIUM: 2000 }

  it('is the server’s amount for that package, and nothing for the others', () => {
    expect(upgradeCredit(credits, 'INV_PRO', ['INV_PRO', 'GALLERY_PREMIUM'])).toBe(2999)
    expect(upgradeCredit(credits, 'GALLERY_BASIC')).toBe(0)
    expect(upgradeCredit(undefined, 'INV_PRO')).toBe(0)
  })

  it('counts once, on the higher of two packages of a family', () => {
    const cart = ['INV_PRO', 'INV_PREMIUM']
    expect(upgradeCredit(credits, 'INV_PRO', cart)).toBe(0)
    expect(upgradeCredit(credits, 'INV_PREMIUM', cart)).toBe(2999)
  })
})
