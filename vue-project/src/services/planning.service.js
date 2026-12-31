import { api } from '@/services/api'

const unwrap = (response) => response?.data ?? response ?? null
const url = (eventId, path) => `/events/${encodeURIComponent(eventId)}/${path}`

/** Meetings and payments, with the deadlines of tasks and expenses beside them. */
export const eventCalendarService = {
  /** @returns {Promise<{currency: string, items: object[]}>} */
  list: (eventId) => api.get(url(eventId, 'calendar')).then(unwrap),
  add: (eventId, entry) => api.post(url(eventId, 'calendar'), entry).then(unwrap),
  change: (eventId, id, entry) => api.put(url(eventId, `calendar/${id}`), entry).then(unwrap),
  remove: (eventId, id) => api.del(url(eventId, `calendar/${id}`)),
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
  remove: (eventId, id) => api.del(url(eventId, `moodboard/${id}`)),
}

/** Pieces of the board put together as one idea (AG-81); each answer is all of them. */
export const collectionsService = {
  list: (eventId) => api.get(url(eventId, 'moodboard/collections')).then(unwrap),
  add: (eventId, one) => api.post(url(eventId, 'moodboard/collections'), one).then(unwrap),
  change: (eventId, id, one) => api.put(url(eventId, `moodboard/collections/${id}`), one).then(unwrap),
  remove: (eventId, id) => api.del(url(eventId, `moodboard/collections/${id}`)).then(unwrap),
}

/** The couple's own playlist: its Spotify address and its songs. */
export const playlistService = {
  get: (eventId) => api.get(url(eventId, 'playlist')).then(unwrap),
  save: (eventId, playlist) => api.put(url(eventId, 'playlist'), playlist).then(unwrap),
}
