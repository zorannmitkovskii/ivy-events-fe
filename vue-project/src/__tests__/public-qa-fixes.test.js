import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { nextTick } from 'vue'

/**
 * Defects from the public-site QA pass of 2026-12-18.
 *
 * <p>Each case is one thing a visitor saw on production: an invented
 * invitation address showing somebody's wedding, a countdown stuck on three
 * zeros after the day, and Google Analytics loading for people who declined.
 */

vi.mock('@/services/baseUrl', () => ({ baseUrl: 'http://api.test' }))

const { isKnownDesign } = await import('@/router/knownDesigns')
const CountdownTimer = (await import('@/components/invitations/shared/CountdownTimer.vue')).default
const { setConsent, consentState, resetSiteAnalyticsForTest } = await import('@/composables/useSiteAnalytics')
const { hasConsent: journeyConsent } = await import('@/composables/useContentJourney')

describe('isKnownDesign', () => {
  it('accepts every preset and the builder', () => {
    for (const id of ['coastal-breeze', 'elegant-chateau', 'editorial', 'modern-collage', 'parisian-wedding', 'persian-wedding', 'my-wedding']) {
      expect(isKnownDesign(id), id).toBe(true)
    }
  })

  it('refuses an address that names no design', () => {
    for (const id of ['demo-birthday', 'nepostoi-xyz', '', undefined, 'toString', '__proto__']) {
      expect(isKnownDesign(id), String(id)).toBe(false)
    }
  })
})

describe('CountdownTimer', () => {
  const i18n = createI18n({
    legacy: false,
    locale: 'mk',
    messages: {
      mk: {
        invitation: {
          days: 'Денови', hours: 'Часови', minutes: 'Минути', seconds: 'Секунди',
          countdownPassed: 'Големиот ден помина.',
          countdownToday: 'Денес е големиот ден!',
        },
      },
    },
  })

  const mountAt = (targetDate) => mount(CountdownTimer, {
    props: { targetDate, label: 'Одбројуваме' },
    global: { plugins: [i18n] },
  })

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-18T12:00:00'))
  })

  afterEach(() => vi.useRealTimers())

  it('says the day has passed instead of showing zeros', async () => {
    const w = mountAt('2026-10-04T18:00:00')
    await nextTick()

    expect(w.find('[data-testid="countdown-passed"]').text()).toBe('Големиот ден помина.')
    expect(w.find('.countdown-units').exists()).toBe(false)
    expect(w.text()).not.toContain('Одбројуваме')
  })

  it('counts down to a day still ahead', async () => {
    const w = mountAt('2026-12-20T12:00:00')
    await nextTick()

    expect(w.find('[data-testid="countdown-passed"]').exists()).toBe(false)
    expect(w.find('.countdown-value').text()).toBe('2')
  })

  it('does not claim an unreadable date is over', async () => {
    const w = mountAt('not a date')
    await nextTick()

    expect(w.find('[data-testid="countdown-passed"]').exists()).toBe(false)
  })

  it('does not claim a missing date is over (new Date(null) is 1970)', async () => {
    const w = mountAt(null)
    await nextTick()

    expect(w.find('[data-testid="countdown-passed"]').exists()).toBe(false)
    expect(w.find('[data-testid="countdown-today"]').exists()).toBe(false)
  })

  it('says it is today while the day is on, not that it has passed', async () => {
    const w = mountAt('2026-12-18T10:00:00')
    await nextTick()

    expect(w.find('[data-testid="countdown-today"]').text()).toBe('Денес е големиот ден!')
    expect(w.find('[data-testid="countdown-passed"]').exists()).toBe(false)
  })
})

describe('Google Analytics consent', () => {
  beforeEach(() => {
    localStorage.clear()
    resetSiteAnalyticsForTest()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }))
  })

  afterEach(() => {
    delete window.ivyLoadAnalytics
    delete window.ivyDisableAnalytics
    vi.unstubAllGlobals()
  })

  it('loads only after the visitor accepts', () => {
    window.ivyLoadAnalytics = vi.fn()

    setConsent(false)
    expect(window.ivyLoadAnalytics).not.toHaveBeenCalled()

    setConsent(true)
    expect(window.ivyLoadAnalytics).toHaveBeenCalledTimes(1)
  })

  it('stops Google Analytics when the visitor withdraws', () => {
    window.ivyDisableAnalytics = vi.fn()

    setConsent(true)
    setConsent(false)

    expect(window.ivyDisableAnalytics).toHaveBeenCalledTimes(1)
  })

  it('asks again when the answer was given to the older banner text', () => {
    // The first banner said nothing went to third parties; it stored no version.
    localStorage.setItem('cookie_consent', 'accepted')

    expect(consentState()).toBe(null)
    expect(journeyConsent()).toBe(false)

    setConsent(true)
    expect(consentState()).toBe('accepted')
    expect(journeyConsent()).toBe(true)
  })

  it('keeps a no given to the older banner text', () => {
    localStorage.setItem('cookie_consent', 'rejected')

    expect(consentState()).toBe('rejected')
  })

  it('does not break when the loader is absent', () => {
    expect(() => setConsent(true)).not.toThrow()
  })
})
