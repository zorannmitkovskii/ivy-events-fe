import { api } from '@/services/api'

const at = (value) => encodeURIComponent(value)

/** What an accepted quote turns into, from both sides; the server decides who may do what. */
export const bookingsService = {
  /** Every inquiry the caller sent, with its latest quote and its booking. */
  deals() {
    return api.get('/inquiries/deals')
  },

  /** `data` is null while the inquiry has led to no booking. */
  forInquiry(inquiryId) {
    return api.get(`/inquiries/${at(inquiryId)}/booking`)
  },

  confirmAsVendor(bookingId) {
    return api.post(`/bookings/${at(bookingId)}/confirm/vendor`)
  },

  /** Keeps the date for the client of this offer until `until`; again moves the hour. */
  hold(quoteId, until, startsAt = null, endsAt = null) {
    return api.post(`/quotes/${at(quoteId)}/hold`, { until, startsAt, endsAt })
  },

  releaseHold(quoteId) {
    return api.del(`/quotes/${at(quoteId)}/hold`)
  },

  cancel(bookingId, reason) {
    return api.post(`/bookings/${at(bookingId)}/cancel`, { reason })
  },

  schedule(bookingId) {
    return api.get(`/bookings/${at(bookingId)}/schedule`)
  },

  /** Deposit and balance, from the quote. Asking twice returns the same plan. */
  buildSchedule(bookingId) {
    return api.post(`/bookings/${at(bookingId)}/schedule`, {})
  },

  /** Records money that already changed hands; nothing is charged. */
  recordPayment(installmentId, amount) {
    return api.post(`/installments/${at(installmentId)}/payment`, { amount })
  },
}
