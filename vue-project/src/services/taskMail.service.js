import { api } from "@/services/api";

const unwrap = (response) => response?.data ?? response ?? null;
const url = (eventId) => `/events/${encodeURIComponent(eventId)}/task-mail`;

/** The daily mail about an event's tasks (TD-03). `available` says whether the package includes it. */
export const taskMailService = {
  get(eventId) {
    return api.get(url(eventId)).then(unwrap);
  },

  set(eventId, enabled) {
    return api.put(url(eventId), { enabled }).then(unwrap);
  },

  /** From the link in the mail, with no account. A wrong token gets the same answer. */
  unsubscribe(token) {
    return api.post("/public/task-mail/unsubscribe", { token });
  },
};
