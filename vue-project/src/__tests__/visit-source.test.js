import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

/** Which post brings customers: the source of a visit and its steps to buying. */

const fetchMock = vi.fn()
vi.mock('@/services/baseUrl', () => ({ baseUrl: 'http://api.test' }))

const { sourceFrom, visitSource, readLandingAgain } = await import('@/utils/visitSource')
const { setConsent, flush, stepOfRoute, trackStep, trackCheckout, trackPaid, installSiteAnalytics, resetSiteAnalyticsForTest } =
  await import('@/composables/useSiteAnalytics')

const KEY = 'ivy_visit_source'
const DAY = 24 * 60 * 60 * 1000

function open(address) {
  window.history.replaceState(null, '', address)
  readLandingAgain()
}
const sent = () => fetchMock.mock.calls.map((call) => JSON.parse(call[1].body))
const events = () => sent().flatMap((body) => body.events)
const steps = () => events().filter((e) => e.type === 'STEP').map((e) => e.label)

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  sessionStorage.clear()
  resetSiteAnalyticsForTest()
  open('/mk')
  fetchMock.mockResolvedValue({ ok: true })
  vi.stubGlobal('fetch', fetchMock)
  window.ivyTrack = vi.fn()
})
afterEach(() => {
  delete window.ivyTrack
  vi.unstubAllGlobals()
})

describe('where a visit came from', () => {
  it('takes the campaign tags of the link', () => {
    expect(sourceFrom('?utm_source=Instagram&utm_medium=bio&utm_campaign=zima27', '')).toBe('instagram / bio / zima27')
  })
  it('drops an address somebody put into a tag', () => {
    expect(sourceFrom('?utm_source=mail&utm_content=ana%40mail.mk', '')).toBe('mail')
  })
  it('knows the app a link without tags was opened from', () => {
    expect(sourceFrom('?fbclid=abc', '')).toBe('facebook')
    expect(sourceFrom('', 'https://l.instagram.com/?u=x')).toBe('instagram.com')
    expect(sourceFrom('', 'https://www.google.com/')).toBe('google.com')
  })
  it('is not the bank, Google sign-in or our own pages', () => {
    for (const from of ['https://vpos.cpay.com.mk/mk-MK', 'https://accounts.google.com/', 'https://auth.ivyevents.mk/x', 'https://ivyevents.mk/mk', '']) {
      expect(sourceFrom('', from, 'ivyevents.mk'), from).toBe('')
    }
  })
  it('is kept for a later visit, and forgotten after 30 days', () => {
    open('/mk?utm_source=instagram')
    expect(visitSource(DAY)).toBe('instagram')
    open('/mk')
    expect(visitSource(20 * DAY)).toBe('instagram')
    expect(visitSource(40 * DAY)).toBeNull()
  })
})

describe('consent', () => {
  it('stores and sends nothing before a yes', () => {
    open('/mk?utm_source=instagram')
    trackStep('design_opened')
    trackCheckout('ref-1', 1990, 'MKD')
    trackPaid('ref-1')
    expect(localStorage.getItem(KEY)).toBeNull()
    expect(sessionStorage.length).toBe(0)
    expect(fetchMock).not.toHaveBeenCalled()
    expect(window.ivyTrack).not.toHaveBeenCalled()
  })
  it('sends the source with the visit after a yes, and forgets it after a no', () => {
    open('/mk?utm_source=instagram&utm_medium=bio')
    setConsent(true)
    flush()
    expect(sent()[0].source).toBe('instagram / bio')
    setConsent(false)
    expect(localStorage.getItem(KEY)).toBeNull()
  })
})

describe('steps', () => {
  const route = (query = {}, path = '/mk/invitations/boho') => ({ name: 'weddingInvitation', path, fullPath: path, query })

  it('tells an example, a new invitation and somebody’s own invitation apart', () => {
    expect(stepOfRoute(route())).toBe('design_opened')
    expect(stepOfRoute(route({ edit: 'true', new: '1' }))).toBe('editor_opened')
    expect(stepOfRoute(route({ eventId: '1' }))).toBeNull()
    expect(stepOfRoute(route({ edit: 'true', eventId: '1' }))).toBeNull()
    expect(stepOfRoute({ name: 'designs', query: {} })).toBeNull()
  })

  it('counts each page once, the one already open when the visitor accepts included', () => {
    let after
    const router = { currentRoute: { value: route() }, afterEach: (fn) => { after = fn } }
    installSiteAnalytics(router)
    after(route())
    setConsent(true)
    after(route({ variant: '2' }))
    after(route({ edit: 'true', new: '1' }))
    flush()
    expect(steps()).toEqual(['design_opened', 'editor_opened'])
  })

  it('counts a confirmed payment once, with its amount, only for the order this visit started', () => {
    setConsent(true)
    trackCheckout('ref-1', 1990, 'MKD')
    trackPaid('another')
    trackPaid('ref-1')
    trackPaid('ref-1')
    flush()
    expect(steps()).toEqual(['checkout_started'])
    expect(events().filter((e) => e.type === 'PURCHASE').map((e) => e.valueAmount)).toEqual([1990])
    expect(window.ivyTrack.mock.calls).toEqual([
      ['begin_checkout', {}],
      ['purchase', { value: 1990, currency: 'MKD' }],
    ])
  })
})
