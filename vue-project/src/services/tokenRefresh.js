import { keycloakClientConfig, tokenEndpoint } from '@/services/keycloakClient'

/**
 * Trading the refresh token for a new access token, straight with Keycloak.
 *
 * <p>The app used to post the refresh token to `/public/users/refresh-token`,
 * an endpoint that stopped existing when sign-in moved to zm-iam-service. Every
 * refresh failed, so every session ended when its first access token did —
 * five minutes in. eventFE is a public client, so the refresh grant needs no
 * secret and no service in between.
 *
 * <p>Deliberately free of the axios client: `api.js` imports this, and this
 * importing it back would be a cycle.
 */

/**
 * Keycloak refused the refresh token: the session is over (idle or maximum
 * lifespan reached, signed out elsewhere). The one failure that means "sign in
 * again" — a dropped connection does not.
 */
export class SessionExpiredError extends Error {
  constructor(message) {
    super(message)
    this.name = 'SessionExpiredError'
  }
}

/** Keycloak answers a refused refresh token with 400 invalid_grant. */
const REFUSED = new Set([400, 401])

/*
 * Refresh-token rotation (IVA-14.1).
 *
 * Keycloak now hands out a new refresh token with every refresh and kills the
 * one that was used (revokeRefreshToken, refreshTokenMaxReuse = 0). A refresh
 * token is therefore good for exactly one request, and two requests carrying
 * the same one end the session: the second is refused.
 *
 * Two tabs of the app share localStorage, so without care they do exactly
 * that: both wake up a minute before the access token expires and both send
 * the token they read a moment ago. The rules below prevent it:
 *
 *  1. One refresh at a time per tab (`inFlight`).
 *  2. One refresh at a time per browser: the Web Locks API, which every tab of
 *     the origin shares. Where it is missing, a short-lived marker in
 *     localStorage stands in for it.
 *  3. The refresh token is read INSIDE the lock, never before. If it is not
 *     the one this tab saw when it asked, another tab has already refreshed:
 *     its tokens are taken as they are and no request is sent.
 *  4. A refusal is believed only if the token that was refused is still the
 *     stored one. If the store moved on meanwhile, the newer tokens are used.
 */
const LOCK_NAME = 'ivy-token-refresh'
const FALLBACK_LOCK_KEY = 'ivy-token-refresh-lock'
/** A marker older than this belongs to a tab that died holding it. */
const FALLBACK_LOCK_TTL_MS = 12_000
/** The lock must never be held by a request that hangs. */
const REQUEST_TIMEOUT_MS = 10_000
/** Tokens taken over from another tab must still be good for this long. */
const ADOPT_MIN_VALIDITY_MS = 30_000

const read = (key) => {
  try { return localStorage.getItem(key) } catch { return null }
}

function storedTokens() {
  return { access_token: read('access_token'), refresh_token: read('refresh_token'), id_token: read('id_token') }
}

function expiryOf(token) {
  try {
    const part = String(token).split('.')[1]
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/'))
    const exp = JSON.parse(json).exp
    return exp ? exp * 1000 : null
  } catch {
    return null
  }
}

function accessTokenUsable() {
  const exp = expiryOf(read('access_token'))
  return !!exp && exp - Date.now() > ADOPT_MIN_VALIDITY_MS
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** For browsers without Web Locks: best effort, and it expires on its own. */
async function withFallbackLock(work) {
  const me = `${Date.now()}-${Math.random().toString(36).slice(2)}`
  const deadline = Date.now() + FALLBACK_LOCK_TTL_MS
  for (;;) {
    let holder = null
    try { holder = JSON.parse(read(FALLBACK_LOCK_KEY) || 'null') } catch { holder = null }
    const free = !holder || Date.now() - holder.at > FALLBACK_LOCK_TTL_MS
    if (free || Date.now() > deadline) break
    await sleep(100)
  }
  try { localStorage.setItem(FALLBACK_LOCK_KEY, JSON.stringify({ id: me, at: Date.now() })) } catch { /* no storage */ }
  try {
    return await work()
  } finally {
    try {
      const holder = JSON.parse(read(FALLBACK_LOCK_KEY) || 'null')
      if (holder?.id === me) localStorage.removeItem(FALLBACK_LOCK_KEY)
    } catch { /* no storage */ }
  }
}

function withRefreshLock(work) {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : null
  if (locks?.request) return locks.request(LOCK_NAME, work)
  return withFallbackLock(work)
}

async function requestNewTokens(refreshToken) {
  const form = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
    client_id: keycloakClientConfig().clientId,
  })

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
  const timer = controller ? setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS) : null
  try {
    return await fetch(tokenEndpoint(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form,
      ...(controller ? { signal: controller.signal } : {}),
    })
  } finally {
    if (timer) clearTimeout(timer)
  }
}

async function refreshInsideLock(seenBefore) {
  const refreshToken = read('refresh_token')
  if (!refreshToken) throw new SessionExpiredError('No refresh token')

  // Rule 3: another tab refreshed while this one waited for the lock.
  if (seenBefore && refreshToken !== seenBefore && accessTokenUsable()) return storedTokens()

  const response = await requestNewTokens(refreshToken)

  if (REFUSED.has(response.status)) {
    // Rule 4: refused, but the store has a newer token than the one sent
    // (a tab without Web Locks, or a sign-in in another tab). Not the end.
    const now = read('refresh_token')
    if (now && now !== refreshToken && accessTokenUsable()) return storedTokens()
    throw new SessionExpiredError(`Refresh token refused (${response.status})`)
  }
  if (!response.ok) throw new Error(`Token refresh failed (${response.status})`)

  const data = await response.json()
  // The new refresh token first: it is the one that must never be lost. The
  // old one is already dead on the server.
  for (const key of ['refresh_token', 'access_token', 'id_token']) {
    if (data[key]) localStorage.setItem(key, data[key])
  }
  return data
}

let inFlight = null

/**
 * Trades the refresh token for new tokens and stores them.
 *
 * Resolves to an object with at least `access_token`. Safe to call from
 * several places and several tabs at once: only one request reaches Keycloak.
 * A dropped connection rejects with a plain error and leaves the session as
 * it was, which is what keeps offline check-in usable past the token's expiry.
 */
export function refreshTokens() {
  if (inFlight) return inFlight
  const seenBefore = read('refresh_token')
  if (!seenBefore) return Promise.reject(new SessionExpiredError('No refresh token'))

  inFlight = Promise.resolve()
    .then(() => withRefreshLock(() => refreshInsideLock(seenBefore)))
    .finally(() => { inFlight = null })
  return inFlight
}
