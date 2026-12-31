import { api } from '@/services/api'
import { unwrap } from '@/services/agencyRegistry.service'

const of = (eventId) => `/events/${encodeURIComponent(eventId)}/agency-services`

/** The agency's own opinion of its vendors; never on a public profile (AG-90). */
export const vendorRatingsService = {
  async all() {
    return unwrap(await api.get('/agency/vendors/ratings')) || []
  },
  /** The caller's own, for one event. */
  async mine(eventId) {
    return unwrap(await api.get(`${of(eventId)}/ratings`)) || []
  },
  async rate(eventId, serviceId, marks) {
    return unwrap(await api.put(`${of(eventId)}/${encodeURIComponent(serviceId)}/rating`, marks))
  },
}
