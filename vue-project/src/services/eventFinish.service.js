import { api } from '@/services/api'
import { unwrap } from '@/services/agencyRegistry.service'

const at = (eventId, rest) => `/events/${encodeURIComponent(eventId)}/${rest}`

/** What stays open after an event, that it is done, and what the client is given (AG-108). */
export const eventFinishService = {
  state: (eventId) => api.get(at(eventId, 'finish')).then(unwrap),
  finish: (eventId) => api.post(at(eventId, 'finish')).then(unwrap),
  reopen: (eventId) => api.del(at(eventId, 'finish')).then(unwrap),
  handover: (eventId) => api.get(at(eventId, 'handover')).then(unwrap),
  /** @param {{people: string[], versions: string[], gallery: boolean}} chosen */
  give: (eventId, chosen) => api.post(at(eventId, 'handover'), chosen).then(unwrap),
}
