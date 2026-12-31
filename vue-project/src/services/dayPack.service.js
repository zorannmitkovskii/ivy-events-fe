import { api } from '@/services/api'

const of = (eventId) => `/events/${encodeURIComponent(eventId)}/day-pack`

/** What each person takes along on the day, by version (AG-107). */
export const dayPackService = {
  states: (eventId) => api.get(of(eventId)),
  /** A PDF; the version stays the same while the content does. */
  take: (eventId, kind) => api.post(`${of(eventId)}/${encodeURIComponent(kind)}`, {}, { responseType: 'blob' }),
}
