import { resetAccountState } from '@/services/accountState'
import { interruptImport } from '@/services/importGuard'
import { decodeJwtPayload } from '@/services/jwt'
import { clearOnboarding } from '@/store/onboarding.store'

/**
 * Notices that the token now belongs to somebody else, or to somebody who
 * works for another agency (AG-125): another tab signed out or in, or a
 * refreshed token no longer names the agency.
 *
 * <p>A signed-in screen then starts over from the page this account may open,
 * with nothing of the previous one on it. A public page, an invitation being
 * read or made, is left alone.
 */
const STAFF = ['AGENCY', 'AGENCY_MEMBER']
const PRIVATE = /^\/(mk|sq|en)\/(dashboard|agency|organizer|vendor|admin|account)(\/|$)/

export const goTo = { replace: (path) => window.location.replace(path) }

function account() {
  let claims = null
  try { claims = decodeJwtPayload(localStorage.getItem('access_token')) } catch { /* no storage: nobody */ }
  const staff = STAFF.some((role) => claims?.realm_access?.roles?.includes(role))
  return { person: claims?.sub || '', agency: staff ? claims?.orgId || 'agency' : '' }
}

let seen = account()

/** The tab that signs in or out takes itself where it goes next. */
export function rememberAccount() {
  seen = account()
}

/** Called whenever the token may have changed without this page asking for another account. */
export function checkAccount() {
  const before = seen
  const now = account()
  seen = now
  if (before.person === now.person && before.agency === now.agency) return false
  resetAccountState()
  const left = before.person && (before.person !== now.person || (before.agency && before.agency !== now.agency))
  if (!left) return false

  // The selected event and the event being typed belong to the account or the agency left behind.
  if (before.person === now.person) clearOnboarding()
  try { sessionStorage.clear() } catch { /* no storage */ }

  const [, lang] = PRIVATE.exec(window.location.pathname) || []
  if (!lang) return false
  interruptImport()
  // The sign-in page sends whoever is signed in to their own home.
  goTo.replace(`/${lang}/auth/login`)
  return true
}
