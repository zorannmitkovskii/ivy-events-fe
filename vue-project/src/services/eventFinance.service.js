import { api } from '@/services/api'
import { unwrap } from '@/services/agencyRegistry.service'

const at = (eventId, rest = '') => `/events/${encodeURIComponent(eventId)}/finance${rest}`
const one = encodeURIComponent

/** The money of one of an agency's events; each answer is all of it as it is now (AG-92 to AG-97). */
export const eventFinanceService = {
  desk: (eventId) => api.get(at(eventId)).then(unwrap),
  /** @param {{services: number, feeKind: 'FIXED'|'PERCENT', percent: ?number, base: ?number, fee: ?number, currency: string, note: ?string}} price */
  price: (eventId, price) => api.post(at(eventId, '/price'), price).then(unwrap),
  accept: (eventId, version, name) => api.post(at(eventId, `/price/${one(version)}/accept`), { name }).then(unwrap),
  plan: (eventId, lines) => api.put(at(eventId, '/plan'), { lines }).then(unwrap),
  /** `id` is made here, so a request sent again is not a second payment. */
  receive: (eventId, receipt) => api.post(at(eventId, '/receipts'), receipt).then(unwrap),
  giveBack: (eventId, receiptId, back) => api.post(at(eventId, `/receipts/${one(receiptId)}/returns`), back).then(unwrap),
  mark: (eventId, costId, clientPays, documentId) => api.put(at(eventId, `/costs/${one(costId)}`), { clientPays, documentId }).then(unwrap),
  pay: (eventId, payout) => api.post(at(eventId, '/payouts'), payout).then(unwrap),
  attach: (eventId, details, file) => api.post(at(eventId, '/documents'), formOf(details, file)).then(unwrap),
  share: (eventId, id, shared) => api.put(at(eventId, `/documents/${one(id)}/shared`), { shared }).then(unwrap),
  remove: (eventId, id) => api.del(at(eventId, `/documents/${one(id)}`)).then(unwrap),
  file: (eventId, id) => api.get(at(eventId, `/documents/${one(id)}/file`), { responseType: 'blob' }),
}

export function formOf(details, file) {
  const form = new FormData()
  Object.entries(details).forEach(([key, value]) => { if (value !== null && value !== '' && value !== undefined) form.append(key, value) })
  form.append('file', file)
  return form
}
