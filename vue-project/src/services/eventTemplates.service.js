import { api } from '@/services/api'

const url = (eventId, rest = '') => `/events/${encodeURIComponent(eventId)}/templates${rest}`
const unwrap = (response) => response?.data?.data ?? response?.data ?? response ?? null

/** Templates an agency starts an event from, and the ones it keeps (AG-64). */
export const eventTemplatesService = {
  view: (eventId) => api.get(url(eventId)).then(unwrap),
  apply: (eventId, template, parts) => api.post(url(eventId), { template, parts }).then(unwrap),
  /** What of this event could be kept: no amounts, no lines that name a guest. */
  keepable: (eventId) => api.get(url(eventId, '/keepable')).then(unwrap),
  keep: (eventId, body) => api.post(url(eventId, '/keep'), body).then(unwrap),
  archive: (id) => api.post(`/blueprints/${encodeURIComponent(id)}/archive`),
}
