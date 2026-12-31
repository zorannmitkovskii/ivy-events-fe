/**
 * The one place a session ends (IVA-14.2).
 *
 * <p>Signing out by hand and being signed out because Keycloak refused the
 * refresh token used to be two pieces of code. The second cleared the three
 * tokens and nothing else, so the next person to sign in on that browser
 * inherited the previous one's onboarding state, sessionStorage and selected
 * event. Both now go through `endSession()`.
 *
 * <p>Free of the axios client on purpose: `api.js` imports this.
 */
import { getRuntimeEnv, detectDefaultEnvFromLocation, computeKeycloakBaseUrl } from '@/services/env'
import { decodeJwtPayload } from '@/services/jwt'
import { clearOnboarding } from '@/store/onboarding.store'
import { resetAccountState } from '@/services/accountState'
import { rememberAccount } from '@/services/accountWatch'
import { markDraftOwner } from '@/services/draftOwner'

/** Everything in localStorage that belongs to the signed-in person. */
const SESSION_KEYS = [
  'access_token',
  'refresh_token',
  'id_token',
  // The selected event lives in the onboarding state.
  'onboarding_state_v1',
  // The marker too. Left behind, the next sign-in compares against a subject
  // whose state is already gone and skips a clear it no longer needs.
  'onboarding_owner_v1',
  'ivy_vendor_signup',
  // An agency application that could not be sent; the next account must not send it as its own.
  'ivy_pending_agency_application',
]

/** Who the unsent check-in arrivals left on this device belong to. */
export const CHECKIN_OWNER_KEY = 'ivy-checkin-owner'

function currentSubject() {
  try {
    return decodeJwtPayload(localStorage.getItem('access_token'))?.sub || null
  } catch {
    return null
  }
}

function loadQueue() {
  return import('@/services/checkinQueue').then((m) => m.checkinQueue)
}

/**
 * Arrivals recorded at the door that the server has not received yet
 * (waiting, or refused and waiting for a person to decide). Zero when the
 * browser has no IndexedDB or the database will not open.
 */
export async function unsentCheckInCount() {
  if (typeof indexedDB === 'undefined') return 0
  try {
    return await (await loadQueue()).unsentCount()
  } catch {
    return 0
  }
}

/**
 * The check-in device holds a guest list and unsent arrivals in IndexedDB
 * (IVY-602). A venue tablet handed to the next shift must not still be
 * carrying the last event's names, so the guest list always goes.
 *
 * <p>The unsent arrivals do not go silently: an arrival is a fact about who
 * came, and a session that expired in a dead spot at the door must not erase
 * it. They stay, marked with their owner, and are sent when the same person
 * signs in again; another account signing in deletes them
 * (`claimCheckInQueueFor`).
 */
async function releaseCheckInDevice(owner) {
  if (typeof indexedDB === 'undefined') return
  try {
    const queue = await loadQueue()
    const unsent = await queue.unsentCount()
    if (unsent > 0 && owner) {
      await queue.clearRoster()
      try { localStorage.setItem(CHECKIN_OWNER_KEY, owner) } catch { /* kept anyway */ }
    } else {
      await queue.clearAll()
      try { localStorage.removeItem(CHECKIN_OWNER_KEY) } catch { /* nothing to remove */ }
    }
  } catch {
    // Nothing to clear, or no IndexedDB in this browser. The session has
    // already ended and there is nothing to report.
  }
}

/**
 * Called after a sign-in: unsent arrivals left by somebody else are deleted,
 * the signed-in person's own are kept for the check-in page to send.
 *
 * @returns a promise of true when another account's arrivals were deleted
 */
export async function claimCheckInQueueFor(userId) {
  let owner = null
  try {
    owner = localStorage.getItem(CHECKIN_OWNER_KEY)
  } catch {
    return false
  }
  if (!owner) return false
  try { localStorage.removeItem(CHECKIN_OWNER_KEY) } catch { /* ignore */ }
  if (userId && owner === userId) return false
  try {
    await (await loadQueue()).clearAll()
  } catch { /* nothing to clear */ }
  return true
}

/**
 * Silently ends the Keycloak SSO session using a hidden iframe.
 * The id_token_hint lets Keycloak skip the confirmation screen.
 */
function silentKeycloakLogout(idToken) {
  if (!idToken || typeof document === 'undefined') return

  const env = getRuntimeEnv()
  const appEnv = (env.APP_ENV || detectDefaultEnvFromLocation()).toString().toLowerCase()
  const keycloakUrl = appEnv !== 'local'
    ? computeKeycloakBaseUrl(appEnv)
    : (env.VITE_KEYCLOAK_URL || computeKeycloakBaseUrl(appEnv))
  const realm = appEnv !== 'local' ? 'event-app' : (env.VITE_KEYCLOAK_REALM || 'event-app')

  const logoutUrl =
    `${keycloakUrl}/realms/${realm}/protocol/openid-connect/logout` +
    `?id_token_hint=${encodeURIComponent(idToken)}`

  const iframe = document.createElement('iframe')
  iframe.style.display = 'none'
  iframe.src = logoutUrl
  document.body.appendChild(iframe)
  setTimeout(() => { try { iframe.remove() } catch (_) {} }, 5000)
}

/**
 * Ends the session on this browser.
 *
 * @param reason 'logout' (the person asked) or 'expired' (Keycloak refused the
 *               refresh token). Only a manual sign-out ends the Keycloak
 *               session too: an expired one is already over there.
 * @returns a promise that settles when the check-in device is released. The
 *          storage is cleared synchronously, before this function returns, so
 *          callers that do not wait are signed out all the same.
 */
export function endSession({ reason = 'logout' } = {}) {
  const owner = currentSubject()
  markDraftOwner(owner)

  if (reason === 'logout') {
    let idToken = null
    try { idToken = localStorage.getItem('id_token') } catch { /* no storage */ }
    try { silentKeycloakLogout(idToken) } catch { /* never blocks signing out */ }
  }

  for (const key of SESSION_KEYS) {
    try { localStorage.removeItem(key) } catch { /* no storage */ }
  }
  try { sessionStorage.clear() } catch { /* no storage */ }

  // In memory as well: the storage key is gone, but a page that stays open
  // (sign-out does not reload) would still hold the previous person's event.
  try { clearOnboarding() } catch { /* the storage half is already done */ }
  try { localStorage.removeItem('onboarding_state_v1') } catch { /* no storage */ }

  resetAccountState()
  rememberAccount()

  return releaseCheckInDevice(owner)
}
