import { api } from "@/services/api";

const unwrap = (response) => response?.data ?? response ?? null;
const url = (eventId) => `/events/${encodeURIComponent(eventId)}/households`;

/** A household written as one thing: the family, its members and who answers for them (TD-02). */
export const householdsService = {
  create(eventId, body) {
    return api.post(`${url(eventId)}/with-members`, body).then(unwrap);
  },

  /** Members left out of the body are deleted. */
  update(eventId, key, body) {
    return api.put(`${url(eventId)}/${encodeURIComponent(key)}`, body).then(unwrap);
  },

  remove(eventId, key, withMembers) {
    return api.del(`${url(eventId)}/${encodeURIComponent(key)}`, { params: { withMembers } });
  },
};
