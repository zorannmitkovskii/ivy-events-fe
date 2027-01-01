import { api } from '@/services/api'
import { unwrap } from '@/services/agencyRegistry.service'

const of = (eventId) => `/events/${encodeURIComponent(eventId)}/payment-link`
const open = (token) => `/public/payment-links/${encodeURIComponent(token)}`
const KEY = 'ivy:payLink'

/** A link with which the agency's client pays for the event (AG-26). */
export const paymentLinkService = {
  /** `{ status, createdAt, expiresAt, packages, addOns, token }`, or null; the token only right after it is made. */
  async current(eventId) {
    return unwrap(await api.get(of(eventId)))
  },
  async create(eventId, order) {
    return unwrap(await api.post(of(eventId), order))
  },
  async revoke(eventId) {
    await api.del(of(eventId))
  },

  // The client's side: the link is all they have.
  async read(token) {
    return unwrap(await api.get(open(token)))
  },
  async pay(token, client) {
    return unwrap(await api.post(open(token), client))
  },
}

/** Which link a payment was started from: the bank returns to the site without it. */
export function rememberPayLink(reference, token) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ reference, token }))
  } catch { /* private window: the client still has the link */ }
}

export function payLinkOf(reference) {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) || 'null')
    return kept && reference && kept.reference === reference ? kept.token : ''
  } catch {
    return ''
  }
}
