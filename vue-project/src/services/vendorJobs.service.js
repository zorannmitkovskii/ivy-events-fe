import { api } from '@/services/api'
import { unwrap } from '@/services/vendorWorkspace.service'

const at = (id) => encodeURIComponent(id)
const job = (bookingId) => `/vendor-portal/jobs/${at(bookingId)}`
const one = async (answer) => unwrap(await answer)
const list = async (answer) => unwrap(await answer) ?? []
const withFile = (file, more = {}) => {
  const form = new FormData()
  if (file) form.append('file', file)
  Object.entries(more).forEach(([key, value]) => value && form.append(key, value))
  return form
}

/** One agreed job from the inside: what is to be done, by whom, and how it goes. Every change answers with the whole. */
export const vendorJobsService = {
  read: (bookingId) => one(api.get(job(bookingId))),
  write: (bookingId, card) => one(api.put(job(bookingId), card)),
  /** @param {string} stamp what was on the screen, so a newer order is never confirmed unseen */
  confirm: (bookingId, stamp) => one(api.post(`${job(bookingId)}/receipt`, { stamp })),
  attach: (bookingId, file) => one(api.post(`${job(bookingId)}/files`, withFile(file))),
  detach: (bookingId, id) => one(api.del(`${job(bookingId)}/files/${at(id)}`)),
  file: (bookingId, id) => api.get(`${job(bookingId)}/files/${at(id)}`, { responseType: 'blob' }),
  followTerm: (bookingId) => one(api.post(`${job(bookingId)}/term`)),

  /** Orders agencies sent, in the calendar or not yet. */
  agencyOrders: () => list(api.get('/vendor-portal/agency-orders')),
  receive: (serviceId, form) => one(api.post(`/vendor-portal/agency-orders/${at(serviceId)}`, form)),
}
