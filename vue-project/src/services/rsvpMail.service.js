import { api } from "@/services/api";

const unwrap = (response) => response?.data ?? response ?? null;
const url = (eventId) => `/events/${encodeURIComponent(eventId)}/rsvp-mail`;

/** The mail to the host about every reply. `available` says whether the package includes it. */
export const rsvpMailService = {
  get(eventId) {
    return api.get(url(eventId)).then(unwrap);
  },

  set(eventId, enabled) {
    return api.put(url(eventId), { enabled }).then(unwrap);
  },
};
