import { api } from '@/services/api'
import { unwrap } from '@/services/agencyRegistry.service'

const of = (eventId, lineId) => `/events/${encodeURIComponent(eventId)}/programme-live${lineId ? `/${encodeURIComponent(lineId)}` : ''}`

/** The day as it goes (AG-104). Every answer is the whole day: `{ now, lines, shift }`. */
export const programmeLiveService = {
  now: async (eventId) => unwrap(await api.get(of(eventId))),
  /** @param seen the state on the screen, so a second press or a second person changes nothing */
  act: async (eventId, lineId, action, seen) => unwrap(await api.post(of(eventId, lineId), { action, seen })),
  lock: async (eventId, lineId, locked) => unwrap(await api.put(`${of(eventId, lineId)}/lock`, { locked })),
  /** @param lines the new times exactly as they were shown */
  move: async (eventId, lineId, lines) => unwrap(await api.post(`${of(eventId, lineId)}/move`, { lines })),
}
