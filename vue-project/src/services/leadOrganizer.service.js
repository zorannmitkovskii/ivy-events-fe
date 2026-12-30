import { api } from "@/services/api";

const at = (eventId) => `/events/${encodeURIComponent(eventId)}/primary-organizer`;
const unwrap = (response) => response?.data ?? response;

/** Who leads an agency's event; its owner alone reads and changes it (AG-06). */
export const leadOrganizerService = {
  /** @returns {Promise<{primaryOrganizerId: string|null, team: {id: string, name: string}[]}>} */
  async get(eventId) {
    return unwrap(await api.get(at(eventId)));
  },

  async assign(eventId, organizerId) {
    return unwrap(await api.put(at(eventId), { organizerId }));
  },
};
