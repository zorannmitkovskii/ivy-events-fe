import { beforeEach, describe, expect, it, vi } from 'vitest'
import { deviceKind, flush, resetSiteAnalyticsForTest, setConsent, trackCheckout, trackPaid, trackStep } from '@/composables/useSiteAnalytics'
import { clearOnboarding, setChosenPackage, setSelectedCategory } from '@/store/onboarding.store'

/** Every step is one record; what was for whom is in codes, never in names (QA-01). */
const sent = () => {
  flush()
  return fetch.mock.calls.flatMap(([, { body }]) => JSON.parse(body).events).filter(({ type }) => type === 'STEP')
    .map(({ label, occasion, packageType, device, locale }) => [label, occasion, packageType, device, locale])
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  clearOnboarding()
  resetSiteAnalyticsForTest()
  globalThis.fetch = vi.fn(() => Promise.resolve())
  localStorage.setItem('locale', 'mk')
  setConsent(true)
})

it('an invitation leaves one record per step, also after a reload', () => {
  for (let load = 0; load < 2; load++) {
    trackStep('prices_opened', { occasion: 'WEDDING', packageType: null })
    trackStep('package_chosen', { occasion: 'WEDDING', packageType: 'INV_PRO' })
    setChosenPackage('INV_PRO', 'WEDDING')
    setSelectedCategory('WEDDING')
    trackStep('editor_opened')
    trackStep('invitation_saved')
    sent()
    resetSiteAnalyticsForTest()
  }
  trackCheckout('ref', 7999, 'MKD', { occasion: 'WEDDING', packageType: 'INV_PRO+GALLERY_PREMIUM' })
  trackPaid('ref', true)
  trackPaid('ref', true)
  expect(sent()).toEqual([
    ['prices_opened', 'WEDDING', null, 'TABLET', 'mk'],
    ['package_chosen', 'WEDDING', 'INV_PRO', 'TABLET', 'mk'],
    ['editor_opened', 'WEDDING', 'INV_PRO', 'TABLET', 'mk'],
    ['invitation_saved', 'WEDDING', 'INV_PRO', 'TABLET', 'mk'],
    ['checkout_started', 'WEDDING', 'INV_PRO+GALLERY_PREMIUM', 'TABLET', 'mk'],
    ['published', 'WEDDING', 'INV_PRO+GALLERY_PREMIUM', 'TABLET', 'mk'],
  ])
})

it('a gallery on its own has its own way and no invitation in it', () => {
  trackStep('prices_opened', { occasion: 'GALLERY', packageType: null })
  setChosenPackage('GALLERY_BASIC', 'GALLERY')
  trackStep('package_chosen')
  trackStep('gallery_saved')
  const details = { occasion: 'GALLERY', packageType: 'GALLERY_BASIC' }
  trackCheckout('ref', 2000, 'MKD', details)
  trackPaid('ref')
  expect(sent().map(([label, occasion]) => `${label} ${occasion}`)).toEqual([
    'prices_opened GALLERY', 'package_chosen GALLERY', 'gallery_saved GALLERY', 'checkout_started GALLERY', 'published GALLERY',
  ])
})

it('something added to an invitation already online publishes nothing', () => {
  trackCheckout('ref', 3000, 'MKD', { occasion: 'WEDDING', packageType: 'GALLERY_PREMIUM' })
  trackPaid('ref')
  expect(sent().map(([label]) => label)).toEqual(['checkout_started'])
})

it('nothing is counted without consent', () => {
  setConsent(false)
  trackStep('prices_opened')
  expect(sent()).toEqual([])
})

describe('the device', () => {
  it('is one of three widths', () => {
    expect([390, 820, 1366].map(deviceKind)).toEqual(['PHONE', 'TABLET', 'DESKTOP'])
  })
})

it('an account and the summary are one step each, and nothing is counted without consent (WEB-01)', () => {
  const details = { occasion: 'GALLERY', packageType: 'GALLERY_BASIC' }
  for (let load = 0; load < 2; load++) { trackStep('signed_in', details); trackStep('summary_opened', details) }
  expect(sent().map(([label]) => label)).toEqual(['signed_in', 'summary_opened'])
  fetch.mockClear()
  setConsent(false)
  trackStep('signed_in', { occasion: 'PROM', packageType: 'INV_PRO' })
  expect(sent()).toEqual([])
})
