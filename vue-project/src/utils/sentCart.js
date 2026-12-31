/**
 * What was sent to the bank, for this tab only (US-07). The bank's page unloads
 * ours, so after a payment that did not go through "Try again" knew only the
 * package picked last: an invitation with a gallery came back without the gallery.
 */
const KEY = 'cpay:sentCart'

/** @param items [{ id, category, packageType }] for packages, [{ id, addOn: true }] for extra services */
export function rememberSentCart(eventId, items, code = '') {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ eventId, code, items: items.map(({ id, category, packageType, addOn }) => ({ id, category, packageType, addOn })) }))
  } catch { /* no storage: the package picked last still comes back */ }
}

/** The cart sent for this event, or null. */
export function sentCart(eventId) {
  try {
    const sent = JSON.parse(sessionStorage.getItem(KEY) || 'null')
    return eventId && sent?.eventId === eventId && Array.isArray(sent.items) ? sent : null
  } catch {
    return null
  }
}

/** Paid, or changed by hand: it must not come back. */
export function forgetSentCart() {
  try {
    sessionStorage.removeItem(KEY)
  } catch { /* no storage */ }
}
