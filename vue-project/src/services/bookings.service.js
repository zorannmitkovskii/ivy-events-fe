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
  hold(quoteId, until, startsAt = null, endsAt = null, plan = null) {
    return api.post(`/quotes/${at(quoteId)}/hold`, { until, startsAt, endsAt, ...(plan && { plan }) })
  },

  releaseHold(quoteId) {
    return api.del(`/quotes/${at(quoteId)}/hold`)
  },

  cancel(bookingId, reason) {
    return api.post(`/bookings/${at(bookingId)}/cancel`, { reason })
  },

  /** Suggested other dates, newest first; the agreed one stands until the other side says yes. */
  dateChanges(bookingId) {
    return api.get(`/bookings/${at(bookingId)}/date-changes`)
  },

  askDate(bookingId, change) {
    return api.post(`/bookings/${at(bookingId)}/date-changes`, change)
  },

  acceptDate(bookingId) {
    return api.post(`/bookings/${at(bookingId)}/date-changes/accept`)
  },

  /** The other side's no, or the asking side taking it back. */
  declineDate(bookingId, note = null) {
    return api.post(`/bookings/${at(bookingId)}/date-changes/decline`, { note })
  },

  /** What the vendor shows the client from the day (VD-54). */
  progress(bookingId) {
    return api.get(`/bookings/${at(bookingId)}/progress`)
  },

  /** What the vendor handed over, and the client's answer to one version (VD-56). */
  delivery(bookingId) {
    return api.get(`/bookings/${at(bookingId)}/delivery`)
  },

  answerDelivery(bookingId, id, received, note) {
    return api.post(`/bookings/${at(bookingId)}/delivery/${at(id)}`, { received, note })
  },

  /** What the client said after the job, and whether they may (VD-71). */
  review(bookingId) {
    return api.get(`/bookings/${at(bookingId)}/review`)
  },

  saveReview(bookingId, word) {
    return api.put(`/bookings/${at(bookingId)}/review`, word)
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
