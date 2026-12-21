import { api } from '@/services/api'

const path = (eventId) => `/events/${encodeURIComponent(eventId)}/transfer`

/** An agency handing an event to its client. The agency cannot take it back. */
export const eventTransferService = {
  /** What would happen; changes nothing. */
  preview(eventId, clientEmail) {
    return api.post(`${path(eventId)}/preview`, { clientEmail, retainAgencyReadOnly: false })
  },

  transfer(eventId, clientEmail, retainAgencyReadOnly) {
    return api.post(path(eventId), { clientEmail, retainAgencyReadOnly })
  },
}
