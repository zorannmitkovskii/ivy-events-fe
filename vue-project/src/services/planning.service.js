import { api } from '@/services/api'

const unwrap = (response) => response?.data ?? response ?? null
const url = (eventId, path) => `/events/${encodeURIComponent(eventId)}/${path}`

/** Meetings and payments, with the deadlines of tasks and expenses beside them. */
export const eventCalendarService = {
  /** @returns {Promise<{currency: string, items: object[]}>} */
  list: (eventId) => api.get(url(eventId, 'calendar')).then(unwrap),
  add: (eventId, entry) => api.post(url(eventId, 'calendar'), entry).then(unwrap),
  change: (eventId, id, entry) => api.put(url(eventId, `calendar/${id}`), entry).then(unwrap),
  remove: (eventId, id) => api.delete(url(eventId, `calendar/${id}`)),
  /** The same meeting, held by a colleague (AG-54). */
  reassign: (eventId, id, organizerId) => api.put(url(eventId, `calendar/${id}/organizer`), { organizerId }).then(unwrap),
}

/** The inspiration board: pictures, colours, links and notes. */
export const moodboardService = {
  list: (eventId) => api.get(url(eventId, 'moodboard')).then(unwrap),
  add: (eventId, item) => api.post(url(eventId, 'moodboard'), item).then(unwrap),
  addImage(eventId, file) {
    const form = new FormData()
    form.append('file', file)
    return api.post(url(eventId, 'moodboard/images'), form).then(unwrap)
  },
  change: (eventId, id, item) => api.put(url(eventId, `moodboard/${id}`), item).then(unwrap),
  remove: (eventId, id) => api.delete(url(eventId, `moodboard/${id}`)),
}

/** The couple's own playlist: its Spotify address and its songs. */
export const playlistService = {
  get: (eventId) => api.get(url(eventId, 'playlist')).then(unwrap),
  save: (eventId, playlist) => api.put(url(eventId, 'playlist'), playlist).then(unwrap),
}
