import { api } from "@/services/api";

const base = (eventId, taskId) => `/events/${encodeURIComponent(eventId)}/tasks/${encodeURIComponent(taskId)}/notes`;

/** The team's own notes and documents on a task (AG-66). Every change answers with the whole list. */
export const taskNotesService = {
  of: (eventId, taskId) => api.get(base(eventId, taskId)),
  write: (eventId, taskId, payload) => api.post(base(eventId, taskId), payload),
  change: (eventId, taskId, id, payload) => api.put(`${base(eventId, taskId)}/${encodeURIComponent(id)}`, payload),
  remove: (eventId, taskId, id) => api.del(`${base(eventId, taskId)}/${encodeURIComponent(id)}`),
  attach(eventId, taskId, file) {
    const form = new FormData();
    form.append("file", file);
    return api.post(`${base(eventId, taskId)}/files`, form);
  },
  detach: (eventId, taskId, id) => api.del(`${base(eventId, taskId)}/files/${encodeURIComponent(id)}`),
  /** Asked for with the person's own sign-in each time; there is no address to pass on. */
  download: (eventId, taskId, id) => api.get(`${base(eventId, taskId)}/files/${encodeURIComponent(id)}`, { responseType: "blob" }),
};
