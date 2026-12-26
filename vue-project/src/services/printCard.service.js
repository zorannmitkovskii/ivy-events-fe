import { api } from '@/services/api'

const url = (eventId, end = '') => `/events/${encodeURIComponent(eventId)}/print-card${end}`

/**
 * TD-17 — the QR card for the tables. `card` is what was picked in the dialog:
 * `{ kind, style, size, lang, title, line }`; the server adds the names, the
 * date and the address in the code.
 */
export const printCardService = {
  /** The PDF, as a Blob. */
  pdf(eventId, card) {
    return api.post(url(eventId), card, { responseType: 'blob' })
  },

  /** The same page as a picture. `signal` stops one that is no longer wanted. */
  preview(eventId, card, signal) {
    return api.post(url(eventId, '/preview'), card, { responseType: 'blob', signal })
  },
}
