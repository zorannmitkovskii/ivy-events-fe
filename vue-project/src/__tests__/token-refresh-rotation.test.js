import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Refresh-token rotation (IVA-14.1): Keycloak kills a refresh token the moment
 * it is used. Two requests with the same token end the session, so the app
 * must never send one twice: not from two places in one tab, not from two tabs.
 */

vi.mock('@/services/env', () => ({
  getRuntimeEnv: () => ({ APP_ENV: 'local', VITE_KEYCLOAK_URL: 'http://kc.test', VITE_KEYCLOAK_REALM: 'event-app', VITE_KEYCLOAK_CLIENT_ID: 'eventFE' }),
  detectDefaultEnvFromLocation: () => 'local',
  computeKeycloakBaseUrl: () => 'http://kc.test',
}))

const { refreshTokens, SessionExpiredError } = await import('@/services/tokenRefresh')

const fetchMock = vi.fn()

function jwt(expSecondsFromNow) {
  const payload = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + expSecondsFromNow }))
  return `h.${payload}.s`
}

function answer(status, body = {}) {
  return { ok: status >= 200 && status < 300, status, json: async () => body }
}

const sentRefreshToken = (call) => new URLSearchParams(fetchMock.mock.calls[call][1].body).get('refresh_token')

/** Web Locks as one browser gives them to all its tabs: strictly one at a time. */
function installLocks({ beforeGrant } = {}) {
  let chain = Promise.resolve()
  const request = vi.fn((name, work) => {
    const run = chain.then(async () => {
      await beforeGrant?.()
      return work()
    })
    chain = run.catch(() => null)
    return run
  })
  Object.defineProperty(globalThis.navigator, 'locks', { value: { request }, configurable: true })
  return request
}

beforeEach(() => {
  localStorage.clear()
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
  delete globalThis.navigator.locks
})

describe('rotation: the new refresh token replaces the old one', () => {
  it('stores the rotated token and sends it the next time', async () => {
    installLocks()
    localStorage.setItem('refresh_token', 'r1')
    fetchMock.mockResolvedValueOnce(answer(200, { access_token: jwt(300), refresh_token: 'r2' }))
    fetchMock.mockResolvedValueOnce(answer(200, { access_token: jwt(300), refresh_token: 'r3' }))

    await refreshTokens()
    expect(localStorage.getItem('refresh_token')).toBe('r2')
    await refreshTokens()

    expect(sentRefreshToken(0)).toBe('r1')
    expect(sentRefreshToken(1)).toBe('r2')
    expect(localStorage.getItem('refresh_token')).toBe('r3')
  })

  it('sends one request when several parts of the page ask at once', async () => {
    installLocks()
    localStorage.setItem('refresh_token', 'r1')
    fetchMock.mockResolvedValue(answer(200, { access_token: jwt(300), refresh_token: 'r2' }))

    const results = await Promise.all([refreshTokens(), refreshTokens(), refreshTokens()])

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(results.every((r) => r.refresh_token === 'r2')).toBe(true)
  })

  it('takes the lock every tab of the browser shares', async () => {
    const request = installLocks()
    localStorage.setItem('refresh_token', 'r1')
    fetchMock.mockResolvedValueOnce(answer(200, { access_token: jwt(300), refresh_token: 'r2' }))

    await refreshTokens()

    expect(request).toHaveBeenCalledWith('ivy-token-refresh', expect.any(Function))
  })
})

describe('two tabs', () => {
  it('uses the tokens another tab fetched while this one waited, without a request', async () => {
    const fresh = jwt(300)
    // The other tab holds the lock first and finishes its refresh.
    installLocks({
      beforeGrant: () => {
        localStorage.setItem('refresh_token', 'r2-from-other-tab')
        localStorage.setItem('access_token', fresh)
      },
    })
    localStorage.setItem('refresh_token', 'r1')
    localStorage.setItem('access_token', jwt(-5))

    const data = await refreshTokens()

    expect(fetchMock).not.toHaveBeenCalled()
    expect(data.access_token).toBe(fresh)
    expect(localStorage.getItem('refresh_token')).toBe('r2-from-other-tab')
  })

  it('reads the refresh token inside the lock, never the stale one from before', async () => {
    // The other tab rotated the token but its access token is already old
    // again: a real refresh is needed, and it must carry the NEW token.
    installLocks({
      beforeGrant: () => {
        localStorage.setItem('refresh_token', 'r2')
        localStorage.setItem('access_token', jwt(-5))
      },
    })
    localStorage.setItem('refresh_token', 'r1')
    fetchMock.mockResolvedValueOnce(answer(200, { access_token: jwt(300), refresh_token: 'r3' }))

    await refreshTokens()

    expect(sentRefreshToken(0)).toBe('r2')
    expect(localStorage.getItem('refresh_token')).toBe('r3')
  })

  it('does not end the session when the refused token was already replaced', async () => {
    installLocks()
    localStorage.setItem('refresh_token', 'r1')
    const fresh = jwt(300)
    // No shared lock in the other tab (old browser): it rotated r1 while our
    // request was on its way, so ours is refused.
    fetchMock.mockImplementationOnce(async () => {
      localStorage.setItem('refresh_token', 'r2')
      localStorage.setItem('access_token', fresh)
      return answer(400, { error: 'invalid_grant' })
    })

    const data = await refreshTokens()

    expect(data.access_token).toBe(fresh)
    expect(localStorage.getItem('refresh_token')).toBe('r2')
  })

  it('ends the session when the stored token itself is refused', async () => {
    installLocks()
    localStorage.setItem('refresh_token', 'used-twice')
    fetchMock.mockResolvedValueOnce(answer(400, { error: 'invalid_grant' }))

    await expect(refreshTokens()).rejects.toBeInstanceOf(SessionExpiredError)
  })
})

describe('without Web Locks (older browsers)', () => {
  it('still refreshes, and leaves no lock marker behind', async () => {
    localStorage.setItem('refresh_token', 'r1')
    fetchMock.mockResolvedValueOnce(answer(200, { access_token: jwt(300), refresh_token: 'r2' }))

    await refreshTokens()

    expect(localStorage.getItem('refresh_token')).toBe('r2')
    expect(localStorage.getItem('ivy-token-refresh-lock')).toBeNull()
  })
})

describe('no network (offline check-in)', () => {
  it('keeps the session: the tokens stay and the error is not a session end', async () => {
    installLocks()
    const expired = jwt(-600)
    localStorage.setItem('access_token', expired)
    localStorage.setItem('refresh_token', 'r1')
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))

    const failure = await refreshTokens().catch((e) => e)

    expect(failure).not.toBeInstanceOf(SessionExpiredError)
    expect(localStorage.getItem('refresh_token')).toBe('r1')
    expect(localStorage.getItem('access_token')).toBe(expired)

    // And the next attempt, with signal again, is a normal refresh.
    fetchMock.mockResolvedValueOnce(answer(200, { access_token: jwt(300), refresh_token: 'r2' }))
    await refreshTokens()
    expect(sentRefreshToken(1)).toBe('r1')
  })
})
