import { api } from '@/services/api'
import { formOf } from '@/services/eventFinance.service'
import { unwrap } from '@/services/vendorWorkspace.service'

const one = encodeURIComponent
const at = (bookingId, rest = '') => `/vendor-portal/jobs/${one(bookingId)}/money${rest}`
const books = async (answer) => unwrap(await answer)

/** A vendor's own books for one job; each answer is all of them as they are now (VD-57 to VD-60). */
export const jobMoneyService = {
  books: (bookingId) => books(api.get(at(bookingId))),
  /** @param {{buyer: string, amount: ?number, currency: string}} deal */
  agree: (bookingId, deal) => books(api.put(at(bookingId, '/deal'), deal)),
  plan: (bookingId, lines) => books(api.put(at(bookingId, '/plan'), { lines })),
  /** `id` is made here, so a request sent again is not a second payment. */
  receive: (bookingId, payment) => books(api.post(at(bookingId, '/payments'), payment)),
  giveBack: (bookingId, paymentId, back) => books(api.post(at(bookingId, `/payments/${one(paymentId)}/returns`), back)),
  decide: (bookingId, giveBack, note) => books(api.put(at(bookingId, '/decision'), { giveBack, note })),
  cost: (bookingId, { id, ...cost }) => books(api.put(at(bookingId, `/costs/${one(id)}`), cost)),
  dropCost: (bookingId, id) => books(api.del(at(bookingId, `/costs/${one(id)}`))),
  attach: (bookingId, details, file) => books(api.post(at(bookingId, '/documents'), formOf(details, file))),
  share: (bookingId, id, shared) => books(api.put(at(bookingId, `/documents/${one(id)}/shared`), { shared })),
  remove: (bookingId, id) => books(api.del(at(bookingId, `/documents/${one(id)}`))),
  file: (bookingId, id) => api.get(at(bookingId, `/documents/${one(id)}/file`), { responseType: 'blob' }),

  /** What the vendor shared with the customer of a booking. */
  invoices: (bookingId) => books(api.get(`/bookings/${one(bookingId)}/invoices`)),
  invoice: (bookingId, id) => api.get(`/bookings/${one(bookingId)}/invoices/${one(id)}`, { responseType: 'blob' }),
}
