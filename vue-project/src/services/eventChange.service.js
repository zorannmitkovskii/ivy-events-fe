import { api } from "@/services/api";

const unwrap = (response) => response?.data ?? response ?? null;
const url = (eventId) => `/events/${encodeURIComponent(eventId)}/change`;

/** Putting an event off or calling it off; every answer is what it touches now (AG-48). */
export const eventChangeService = {
  impact: (eventId, to) => api.get(url(eventId), to ? { params: { to } } : undefined).then(unwrap),
  postpone: (eventId, change) => api.post(`${url(eventId)}/postpone`, change).then(unwrap),
  cancel: (eventId, reason) => api.post(`${url(eventId)}/cancel`, { reason }).then(unwrap),
  reinstate: (eventId) => api.post(`${url(eventId)}/reinstate`).then(unwrap),
};
