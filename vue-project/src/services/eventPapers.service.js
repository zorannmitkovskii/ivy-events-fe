import { api } from '@/services/api'
import { unwrap } from '@/services/agencyRegistry.service'

const papers = (eventId) => `/events/${encodeURIComponent(eventId)}/documents`
const wishes = (eventId) => `/events/${encodeURIComponent(eventId)}/guest-wishes`

/** An event's papers; each answer is all of them as they are now (AG-80). */
export const eventPapersService = {
  all: (eventId) => api.get(papers(eventId)).then(unwrap),
  /** @param {{category: string, title: string, openUntil: ?string}} details */
  add(eventId, details, file) {
    const form = new FormData()
    Object.entries(details).forEach(([key, value]) => { if (value) form.append(key, value) })
    form.append('file', file)
    return api.post(papers(eventId), form).then(unwrap)
  },
  addVersion(eventId, id, file) {
    const form = new FormData()
    form.append('file', file)
    return api.post(`${papers(eventId)}/${encodeURIComponent(id)}/versions`, form).then(unwrap)
  },
  change: (eventId, id, details) => api.put(`${papers(eventId)}/${encodeURIComponent(id)}`, details).then(unwrap),
  remove: (eventId, id) => api.del(`${papers(eventId)}/${encodeURIComponent(id)}`).then(unwrap),
  /** Exactly these see this version. @param {string[]} spaces */
  share: (eventId, versionId, spaces) => api.put(`${papers(eventId)}/versions/${encodeURIComponent(versionId)}/shared`, { spaces }).then(unwrap),
  file: (eventId, versionId) => api.get(`${papers(eventId)}/versions/${encodeURIComponent(versionId)}/file`, { responseType: 'blob' }),
}

/** What clients would like changed on the guest list (AG-79). */
export const guestWishesService = {
  all: (eventId) => api.get(wishes(eventId)).then(unwrap),
  /** @param {object} seen the guest as shown beside the wish */
  decide: (eventId, id, accept, seen, answer) => api.post(`${wishes(eventId)}/${encodeURIComponent(id)}/decision`, { accept, seen, answer }).then(unwrap),
}
