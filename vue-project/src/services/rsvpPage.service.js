import { api } from '@/services/api'
import { unwrap } from '@/services/agencyRegistry.service'

const of = (eventId) => `/events/${encodeURIComponent(eventId)}/rsvp-page`
const open = (eventId) => `/public/rsvp/${encodeURIComponent(eventId)}`

/** A page where guests answer without an invitation from Ivy (AG-30). */
export const rsvpPageService = {
  /** `{ included, price, currency, capacity, coming, closesAt }` */
  async settings(eventId) {
    return unwrap(await api.get(of(eventId)))
  },
  async limit(eventId, capacity) {
    return unwrap(await api.put(of(eventId), { capacity }))
  },

  // The guest's side.
  async read(eventId) {
    return unwrap(await api.get(open(eventId)))
  },
  /** @param form what RsvpForm gives */
  async answer(eventId, form) {
    const coming = form.attendance === 'accept'
    return unwrap(await api.post(open(eventId), {
      coming,
      people: form.guests.filter((one) => one.fullName?.trim()).map((one) => ({
        name: one.fullName.trim(), isChild: !!one.isChild, dietary: one.dietary || null, allergies: one.allergies?.trim() || null,
      })),
      email: form.email || null,
      phone: form.phone || null,
      note: form.message?.trim() || null,
    }))
  },
}
