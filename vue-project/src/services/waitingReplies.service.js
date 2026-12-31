import { api } from '@/services/api'

const of = (eventId) => `/events/${encodeURIComponent(eventId)}/waiting-replies`
const unwrap = (response) => (Array.isArray(response?.data) ? response.data : [])

/** Online replies only the host can place: the guest on the list, or somebody else (AG-12). */
export const waitingRepliesService = {
  async list(eventId) {
    return unwrap(await api.get(of(eventId)))
  },

  /** @param {'MERGED'|'ADDED'|'DISMISSED'} as @returns those still waiting */
  async resolve(eventId, id, as) {
    return unwrap(await api.post(`${of(eventId)}/${encodeURIComponent(id)}`, { as }))
  },

  /** What this guest answered before, newest first. */
  async history(guestId) {
    return unwrap(await api.get(`/guests/${encodeURIComponent(guestId)}/answers`))
  },
}
