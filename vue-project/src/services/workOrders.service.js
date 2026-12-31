import { api } from '@/services/api'
import { unwrap } from '@/services/agencyRegistry.service'

const of = (eventId) => `/events/${encodeURIComponent(eventId)}/agency-services`
const open = (token) => `/public/work-orders/${encodeURIComponent(token)}`

/** What a vendor of the agency has to do, and the link they read it on (AG-88). */
export const workOrdersService = {
  /** `{ orders, papers }`; every change answers with the same. */
  async all(eventId) {
    return unwrap(await api.get(`${of(eventId)}/work-orders`)) || { orders: [], papers: [] }
  },
  async send(eventId, serviceId, order) {
    return unwrap(await api.put(`${of(eventId)}/${encodeURIComponent(serviceId)}/work-order`, order))
  },
  async withdraw(eventId, serviceId) {
    return unwrap(await api.del(`${of(eventId)}/${encodeURIComponent(serviceId)}/work-order`))
  },

  // The vendor's side: the link is all they have.
  async read(token) {
    return unwrap(await api.get(open(token)))
  },
  async confirm(token, version, name) {
    return unwrap(await api.post(`${open(token)}/confirmation`, { version, name }))
  },
  async file(token, id) {
    return (await api.get(`${open(token)}/files/${encodeURIComponent(id)}`, { responseType: 'blob' })).data
  },
}
