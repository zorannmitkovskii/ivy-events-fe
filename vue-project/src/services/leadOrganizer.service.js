import { api } from "@/services/api";

const at = (eventId) => `/events/${encodeURIComponent(eventId)}/primary-organizer`;
const onEvent = (eventId) => `/events/${encodeURIComponent(eventId)}/agency-team`;
const unwrap = (response) => response?.data ?? response;

/** Who leads an agency's event; its owner alone reads and changes it (AG-06). */
export const leadOrganizerService = {
  /** @returns {Promise<{primaryOrganizerId: string|null, team: {id: string, name: string}[]}>} */
  async get(eventId) {
    return unwrap(await api.get(at(eventId)));
  },

  /** The agency planning the event and its lead, by name, for its members too; null without an agency (AG-125). */
  async workspace(eventId) {
    return unwrap(await api.get(`${at(eventId)}/workspace`));
  },

  /** Everybody of the caller's agency who could lead an event that is not there yet. */
  async team() {
    return unwrap(await api.get("/agency/organizers/choices")) || [];
  },

  /** @param moveTasks the previous lead's open tasks go to the new one */
  async assign(eventId, organizerId, moveTasks = false) {
    return unwrap(await api.put(at(eventId), { organizerId, moveTasks }));
  },

  /** The agency's people on the event with their open tasks, and who else could join (AG-53). */
  async eventTeam(eventId) {
    return unwrap(await api.get(onEvent(eventId)));
  },

  /** @param work PLANNER, GUEST_MANAGER, CHECK_IN_STAFF or VIEWER */
  async setWork(eventId, userId, work) {
    return unwrap(await api.put(`${onEvent(eventId)}/${encodeURIComponent(userId)}`, { work }));
  },

  /** @param transferTo who takes over the open tasks; or leaveOpen, and they stay with nobody named */
  async removeFromEvent(eventId, userId, transferTo, leaveOpen = false) {
    const params = { ...(transferTo && { transferTo }), ...(leaveOpen && { leaveOpen }) };
    return unwrap(await api.del(`${onEvent(eventId)}/${encodeURIComponent(userId)}`, { params }));
  },
};
