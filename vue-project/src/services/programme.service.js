import { api } from "@/services/api";
import { unwrap } from "@/services/agencyRegistry.service";

const of = (eventId) => `/events/${encodeURIComponent(eventId)}/programme`;

/** The day as the team works by it (AG-103). The guests' part of the same rows is `agenda.service`. */
export const programmeService = {
  async list(eventId) {
    return unwrap(await api.get(of(eventId))) || [];
  },
  async save(eventId, id, line) {
    return unwrap(id ? await api.put(`${of(eventId)}/${encodeURIComponent(id)}`, line) : await api.post(of(eventId), line));
  },
  remove(eventId, id) {
    return api.del(`${of(eventId)}/${encodeURIComponent(id)}`);
  },
  /** @param lines `{ id, was, startsAt, endsAt, nextDay }`, the times the person confirmed */
  async retime(eventId, lines) {
    return unwrap(await api.put(`${of(eventId)}/times`, { lines })) || [];
  },
};
