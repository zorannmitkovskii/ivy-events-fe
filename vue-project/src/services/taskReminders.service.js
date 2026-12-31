import { api } from '@/services/api'

const URL = '/crm/task-reminders'
const at = (id) => `${URL}/${encodeURIComponent(id)}`

/** The agency's own reminders for its tasks (AG-65). Owner only; the server refuses a member. */
export const taskRemindersService = {
  overview: () => api.get(URL),
  save: (id, body) => (id ? api.put(at(id), body) : api.post(URL, body)),
  pause: (id, paused) => api.put(`${at(id)}/paused`, { paused }),
  remove: (id) => api.delete(at(id)),
  history: () => api.get(`${URL}/history`),
  retry: (id) => api.post(`${URL}/history/${encodeURIComponent(id)}/retry`),
}
