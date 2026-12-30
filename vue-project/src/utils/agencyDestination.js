const AGENCY_ADDRESS = /^\/(?:mk|sq|en)\/(?:agency|org)(?:[/?#]|$)/

/**
 * The agency address a sign-in was asked to end on, "" when it was for
 * anything else (AG-38). Somebody headed for the agency workspace is not here
 * to keep the invitation this browser happens to hold.
 */
export function agencyDestination(redirect) {
  return typeof redirect === 'string' && AGENCY_ADDRESS.test(redirect) ? redirect : ''
}
