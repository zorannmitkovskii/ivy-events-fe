import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

/**
 * Errors the visitor ran into, for the traffic dashboard (IVY-906 follow-up).
 *
 * <p>On production every edit and delete by a record id answered 500 for
 * months and nothing counted it. These cases pin what gets counted, how it is
 * named, and — just as much — what never leaves the browser: ids, addresses,
 * and anything at all without consent.
 */

const fetchMock = vi.fn()

vi.mock('@/services/baseUrl', () => ({ baseUrl: 'http://api.test' }))

const {
  setConsent,
  flush,
  apiErrorLabel,
  maskIdentifiers,
  trackApiError,
  trackClientError,
  resetSiteAnalyticsForTest,
} = await import('@/composables/useSiteAnalytics')

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  sessionStorage.clear()
  resetSiteAnalyticsForTest()
  fetchMock.mockResolvedValue({ ok: true })
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

function accept() {
  setConsent(true)
  flush()
  vi.clearAllMocks()
}

function sentErrors() {
  flush()
  return fetchMock.mock.calls
    .flatMap((call) => JSON.parse(call[1].body).events)
    .filter((event) => event.type === 'ERROR')
}

function axiosError(method, url, status) {
  return { config: { method, url }, response: status ? { status } : undefined }
}

describe('apiErrorLabel', () => {
  it('names a failed call by its shape, with the id replaced', () => {
    expect(apiErrorLabel('put', '/guests/edea947b-45d1-4cf3-b1a3-663a5d5fdee5', 500))
      .toBe('PUT /guests/{id} 500')
  })

  it('drops the query string and the API prefix', () => {
    expect(apiErrorLabel('get', 'http://api.test/v1/api/guests?eventId=8924484d-ff82-43f2-b8e2-405813312db9', 403))
      .toBe('GET /guests 403')
  })

  it('replaces a numeric id segment', () => {
    expect(apiErrorLabel('delete', '/tasks/42', 500)).toBe('DELETE /tasks/{n} 500')
  })

  it('names a call that got no answer at all', () => {
    expect(apiErrorLabel('post', '/guests', undefined)).toBe('POST /guests NETWORK')
  })

  it('skips the routine statuses: a refreshed token and an empty lookup', () => {
    expect(apiErrorLabel('get', '/users/me', 401)).toBeNull()
    expect(apiErrorLabel('get', '/users/me', 404)).toBeNull()
  })
})

describe('maskIdentifiers', () => {
  it('removes addresses and long numbers', () => {
    expect(maskIdentifiers('mail ana@example.com phone 38970111222')).toBe('mail {email} phone {n}')
  })
})

describe('recording errors', () => {
  it('records a failed API call with the page it happened on', () => {
    accept()
    trackApiError(axiosError('put', '/guests/edea947b-45d1-4cf3-b1a3-663a5d5fdee5', 500))

    const [error] = sentErrors()
    expect(error.label).toBe('PUT /guests/{id} 500')
    expect(error.path).toBe(window.location.pathname)
  })

  it('records nothing without consent', () => {
    trackApiError(axiosError('put', '/guests/1', 500))
    trackClientError(new TypeError('x is undefined'))

    flush()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('records a script error by type and masked message', () => {
    accept()
    trackClientError(new TypeError('cannot read ana@example.com'))

    expect(sentErrors()[0].label).toBe('JS TypeError: cannot read {email}')
  })

  it('does not count a failed API call twice when it is rethrown', () => {
    accept()
    const rethrown = Object.assign(new Error('Request body validation failed'), { status: 400 })
    trackClientError(rethrown)

    flush()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('stops after twenty on one page load, so a broken page cannot flood the table', () => {
    accept()
    for (let i = 0; i < 30; i += 1) trackApiError(axiosError('get', '/guests', 500))

    expect(sentErrors()).toHaveLength(20)
  })
})
