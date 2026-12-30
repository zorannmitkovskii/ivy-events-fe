import { api } from "@/services/api";

const at = (eventId) => `/events/${encodeURIComponent(eventId)}/primary-organizer`;
const unwrap = (response) => response?.data ?? response;

/** Who leads an agency's event; its owner alone reads and changes it (AG-06). */
export const leadOrganizerService = {
  /** @returns {Promise<{primaryOrganizerId: string|null, team: {id: string, name: string}[]}>} */
  async get(eventId) {
    return unwrap(await api.get(at(eventId)));
  },

  /** Everybody of the caller's agency who could lead an event that is not there yet. */
  async team() {
    return unwrap(await api.get("/agency/organizers/choices")) || [];
  },

  async assign(eventId, organizerId) {
    return unwrap(await api.put(at(eventId), { organizerId }));
  },
};
