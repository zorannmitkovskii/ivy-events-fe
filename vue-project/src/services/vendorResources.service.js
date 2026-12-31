import { api } from '@/services/api'

const at = (id) => encodeURIComponent(id)

/** Who and what does the vendor's work, and which job each of them is on (VD-38). */
export const vendorResourcesService = {
  list: () => api.get('/vendor-portal/resources'),
  add: (one) => api.post('/vendor-portal/resources', one),
  change: (id, one) => api.put(`/vendor-portal/resources/${at(id)}`, one),
  archive: (id, archived = true) => api.post(`/vendor-portal/resources/${at(id)}/archive`, null, { params: { archived } }),

  /** Every job in a period with who does it and what does not work out. */
  plans: (from, to) => api.get('/vendor-portal/plans', { params: { from, to } }),
  /** What is free for a job that is not written down yet. */
  choicesAt: (from, to, guests = null) => api.get('/vendor-portal/plans/choices', { params: { from, to, guests } }),

  plan: (bookingId) => api.get(`/vendor-portal/bookings/${at(bookingId)}/plan`),
  choices: (bookingId) => api.get(`/vendor-portal/bookings/${at(bookingId)}/plan/choices`),
  assign: (bookingId, plan) => api.put(`/vendor-portal/bookings/${at(bookingId)}/plan`, plan),
  handOut: (bookingId, id) => api.post(`/vendor-portal/bookings/${at(bookingId)}/plan/${at(id)}/hand-out`),
  takeBack: (bookingId, id, damaged) => api.post(`/vendor-portal/bookings/${at(bookingId)}/plan/${at(id)}/return`, { damaged }),
}
