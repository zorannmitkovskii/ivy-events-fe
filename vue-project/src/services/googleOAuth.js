import { keycloakClientConfig } from '@/services/keycloakClient'

/**
 * Signing in with Google, through Keycloak, with PKCE.
 *
 * <p>The eventFE client requires PKCE (the IAM manifest declares it). The
 * login and signup pages used to build the Keycloak URL by hand without a
 * code challenge; once IAM applied the manifest, Keycloak refused every one of
 * those requests before Google was ever shown — and the callback page, not
 * recognising the error, fell through to the email-code form with no address.
 *
 * <p>One place builds the URL now, so the two pages cannot drift apart again.
 * The verifier lives in sessionStorage between the redirect out and the
 * redirect back: it has to survive a full page load, and nothing else needs it.
 */

const VERIFIER_KEY = 'google_pkce_verifier'
const INTENT_KEY = 'google_oauth_intent'
const PENDING_KEY = 'google_oauth_pending'
const REDIRECT_KEY = 'google_oauth_redirect'

/** RFC 7636 allows 43–128 characters; 32 random bytes encode to 43. */
const VERIFIER_BYTES = 32

const TOKEN_KEYS = ['access_token', 'refresh_token', 'id_token', 'onboarding_state_v1']

/** Where Keycloak sends the browser back to, in both directions of the flow. */
export function callbackUri(lang) {
  return `${window.location.origin}/${lang}/auth/verify-email`
}

function base64Url(bytes) {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function createCodeVerifier() {
  return base64Url(globalThis.crypto.getRandomValues(new Uint8Array(VERIFIER_BYTES)))
}

/** S256: the base64url SHA-256 of the verifier. */
export async function codeChallengeFor(verifier) {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return base64Url(new Uint8Array(digest))
}

/**
 * The Keycloak authorize URL that goes straight to Google, with a fresh PKCE
 * pair. The verifier is stored for {@link takeCodeVerifier}.
 */
export async function googleAuthUrl(lang) {
  const { keycloakUrl, realm, clientId } = keycloakClientConfig()
  const verifier = createCodeVerifier()
  sessionStorage.setItem(VERIFIER_KEY, verifier)

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: callbackUri(lang),
    response_type: 'code',
    scope: 'openid',
    kc_idp_hint: 'google',
    code_challenge: await codeChallengeFor(verifier),
    code_challenge_method: 'S256',
  })
  return `${keycloakUrl}/realms/${realm}/protocol/openid-connect/auth?${params}`
}

/** The verifier for the code being exchanged — readable once, then gone. */
export function takeCodeVerifier() {
  const verifier = sessionStorage.getItem(VERIFIER_KEY)
  sessionStorage.removeItem(VERIFIER_KEY)
  return verifier
}

/**
 * Starts the Google flow from the login or signup page.
 *
 * <p>With a Keycloak session already open, it is ended first by a full
 * redirect; the page it returns to picks the flow up again through
 * {@link resumePendingGoogleSignIn}. Otherwise the browser goes to Google now.
 *
 * @param intent 'login' lands on the dashboard afterwards, 'signup' on event creation
 * @param returnPath the page to come back to after signing out, e.g. 'auth/login'
 * @param redirect the page asked for before signing in; Google brings nothing back, so it waits here
 */
export async function startGoogleSignIn({ lang, intent, returnPath, redirect }) {
  const idToken = localStorage.getItem('id_token')
  TOKEN_KEYS.forEach((key) => localStorage.removeItem(key))
  sessionStorage.setItem(INTENT_KEY, intent)
  if (redirect) sessionStorage.setItem(REDIRECT_KEY, redirect)
  else sessionStorage.removeItem(REDIRECT_KEY)

  if (idToken) {
    const { keycloakUrl, realm } = keycloakClientConfig()
    sessionStorage.setItem(PENDING_KEY, '1')
    const params = new URLSearchParams({
      id_token_hint: idToken,
      post_logout_redirect_uri: `${window.location.origin}/${lang}/${returnPath}`,
    })
    window.location.href = `${keycloakUrl}/realms/${realm}/protocol/openid-connect/logout?${params}`
    return
  }

  window.location.href = await googleAuthUrl(lang)
}

/** The page asked for, while a Google sign-in is between its sign-out and Google; "" otherwise. */
export function pendingGoogleRedirect() {
  return sessionStorage.getItem(PENDING_KEY) ? sessionStorage.getItem(REDIRECT_KEY) || '' : ''
}

/**
 * Continues a Google sign-in that had to sign out first. `start` is given the
 * page asked for: the sign-out came back without it in the address.
 */
export function resumePendingGoogleSignIn(start) {
  if (!sessionStorage.getItem(PENDING_KEY)) return false
  const redirect = pendingGoogleRedirect()
  sessionStorage.removeItem(PENDING_KEY)
  start({ redirect })
  return true
}

/** The page asked for before the flow, read once when it returns; "" when there was none. */
export function takeGoogleRedirect() {
  const redirect = sessionStorage.getItem(REDIRECT_KEY) || ''
  sessionStorage.removeItem(REDIRECT_KEY)
  return redirect
}

/** 'login' or 'signup', read once when the flow returns. */
export function takeGoogleIntent() {
  const intent = sessionStorage.getItem(INTENT_KEY)
  sessionStorage.removeItem(INTENT_KEY)
  return intent
}
