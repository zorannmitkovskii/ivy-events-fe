import { api } from '@/services/api'
import { unwrap } from '@/services/agencyRegistry.service'

const of = (eventId, more = '') => `/events/${encodeURIComponent(eventId)}/incidents${more}`
const one = (id) => `/${encodeURIComponent(id)}`

/** Problems on the day and urgent phones (AG-105). Every answer is the whole board: `{ incidents, contacts }`. */
export const incidentsService = {
  board: async (eventId) => unwrap(await api.get(of(eventId))),
  save: async (eventId, id, incident) => unwrap(id ? await api.put(of(eventId, one(id)), incident) : await api.post(of(eventId), incident)),
  close: async (eventId, id, solution) => unwrap(await api.post(of(eventId, `${one(id)}/close`), { solution })),
  reopen: async (eventId, id) => unwrap(await api.post(of(eventId, `${one(id)}/reopen`), {})),
  addContact: async (eventId, contact) => unwrap(await api.post(of(eventId, '/contacts'), contact)),
  removeContact: async (eventId, id) => unwrap(await api.del(of(eventId, `/contacts${one(id)}`))),
}
