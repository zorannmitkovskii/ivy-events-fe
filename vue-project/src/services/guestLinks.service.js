import { api } from '@/services/api'

/**
 * A guest's own link: the couple sends it from their phone, the guest opens it
 * with no account. The code always travels in a POST body, never in a URL the
 * server logs.
 */

const unwrap = (response) => response?.data ?? response ?? null

const base = (eventId) => `/events/${encodeURIComponent(eventId)}/guest-links`

export const guestLinksService = {
  // ── the couple ─────────────────────────────────────────────────────

  /** The last message of each kind, per guest. */
  async sent(eventId) {
    return unwrap(await api.get(base(eventId))) || []
  },

  /** @param kind INVITE, REMINDER or ENTRY (the QR for the door) */
  async link(eventId, guestId, kind) {
    return unwrap(await api.post(`${base(eventId)}/${encodeURIComponent(guestId)}`, { kind }))
  },

  markSent(eventId, guestId, kind, via) {
    return api.post(`${base(eventId)}/${encodeURIComponent(guestId)}/sent`, { kind, via })
  },

  /** Emails everybody who has not answered and has an address. */
  async remindByEmail(eventId) {
    return unwrap(await api.post(`/events/${encodeURIComponent(eventId)}/rsvp-reminders/send-now`))
  },

  /** Who a reminder would go to now and what they would read (AG-102). */
  async remindPreview(eventId) {
    return unwrap(await api.get(`/events/${encodeURIComponent(eventId)}/rsvp-reminders/preview`))
  },

  /** Again to those a reminder did not reach. */
  async remindAgain(eventId) {
    return unwrap(await api.post(`/events/${encodeURIComponent(eventId)}/rsvp-reminders/retry`))
  },

  // ── the guest ──────────────────────────────────────────────────────

  async open(code) {
    return unwrap(await api.post('/public/guest-link/open', { code }))
  },

  async reply(code, reply) {
    return unwrap(await api.post('/public/guest-link/reply', { code, ...reply }))
  },

  /** No more mail about the event. */
  mailOff(code) {
    return api.post('/public/guest-link/mail-off', { code })
  },

  async entry(code) {
    return unwrap(await api.post('/public/guest-link/entry', { code }))
  },
}
