import { api } from '@/services/api'

const at = (token) => `/public/offers/${encodeURIComponent(token)}`

/**
 * The offer behind a secret link, for a client without an account (VD-20).
 * Every answer is the whole view: `{ vendorName, clientName, versions, booking, dateChanges, amounts }`.
 */
export const guestOfferService = {
  read: (token) => api.get(at(token)),
  pdf: (token, quoteId, lang) => api.get(`${at(token)}/${encodeURIComponent(quoteId)}/pdf`, { params: { lang }, responseType: 'blob' }),
  accept: (token, quoteId) => api.post(`${at(token)}/accept`, { quoteId, note: null }),
  decline: (token, quoteId, note) => api.post(`${at(token)}/decline`, { quoteId, note }),
  correction: (token, quoteId, note) => api.post(`${at(token)}/correction`, { quoteId, note }),
  answerDate: (token, accept, note) => api.post(`${at(token)}/date-change`, { accept, note }),
  answerDelivery: (token, id, accept, note) => api.post(`${at(token)}/delivery/${encodeURIComponent(id)}`, { accept, note }),
  askAmount: (token, id, form) => api.post(`${at(token)}/amounts/${encodeURIComponent(id)}/ask`, form),
  answerAmount: (token, id, accept, note) => api.post(`${at(token)}/amounts/${encodeURIComponent(id)}/answer`, { accept, note }),
}
