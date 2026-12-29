import { api } from '@/services/api'

const unwrap = (response) => response?.data ?? response ?? null
const url = (eventId, end = '') => `/events/${encodeURIComponent(eventId)}/video${end}`

/**
 * TD-20 — the short video of a published invitation. `available` is false where
 * no videos are made; the card is then not shown at all.
 */
export const invitationVideoService = {
  get(eventId) {
    return api.get(url(eventId)).then(unwrap)
  },

  /** `music`: a song's id, or null for a video without sound. */
  make(eventId, music) {
    return api.post(url(eventId), { music }).then(unwrap)
  },

  /** The MP4, as a Blob. */
  file(eventId) {
    return api.get(url(eventId, '/file'), { responseType: 'blob' })
  },
}
