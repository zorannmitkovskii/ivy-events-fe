import { api } from '@/services/api'

const at = (bookingId, amountId) => `/bookings/${encodeURIComponent(bookingId)}/amounts${amountId ? `/${encodeURIComponent(amountId)}` : ''}`

/** How many, and until when that may change (VD-40). Every answer is the whole view. */
export const bookingAmountsService = {
  of: (bookingId) => api.get(at(bookingId)),
  follow: (bookingId, form) => api.put(at(bookingId), form),
  ask: (bookingId, amountId, form) => api.post(`${at(bookingId, amountId)}/ask`, form),
  accept: (bookingId, amountId, note) => api.post(`${at(bookingId, amountId)}/accept`, { note }),
  decline: (bookingId, amountId, note) => api.post(`${at(bookingId, amountId)}/decline`, { note }),
}
