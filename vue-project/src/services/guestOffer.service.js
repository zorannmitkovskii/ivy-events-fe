import { api } from '@/services/api'

const at = (token) => `/public/offers/${encodeURIComponent(token)}`

/**
 * The offer behind a secret link, for a client without an account (VD-20).
 * Every answer is the whole view: `{ vendorName, clientName, versions, booking, dateChanges }`.
 */
export const guestOfferService = {
  read: (token) => api.get(at(token)),
  accept: (token, quoteId) => api.post(`${at(token)}/accept`, { quoteId, note: null }),
  decline: (token, quoteId, note) => api.post(`${at(token)}/decline`, { quoteId, note }),
  correction: (token, quoteId, note) => api.post(`${at(token)}/correction`, { quoteId, note }),
  answerDate: (token, accept, note) => api.post(`${at(token)}/date-change`, { accept, note }),
}
