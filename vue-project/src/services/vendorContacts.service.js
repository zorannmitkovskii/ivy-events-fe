import { api } from "@/services/api";

const at = (eventId, id) => `/events/${encodeURIComponent(eventId)}/vendor-contacts${id ? `/${encodeURIComponent(id)}` : ""}`;
const list = (response) => response?.data?.data ?? response?.data ?? [];

/** Vendors without an Ivy profile, written down for one event (VD-12). */
export const vendorContactsService = {
  list: async (eventId) => list(await api.get(at(eventId))),
  add: async (eventId, contact) => list(await api.post(at(eventId), contact)),
  change: async (eventId, id, contact) => list(await api.put(at(eventId, id), contact)),
  remove: async (eventId, id) => list(await api.del(at(eventId, id))),
};
