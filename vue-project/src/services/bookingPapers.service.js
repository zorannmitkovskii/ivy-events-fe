import { api } from '@/services/api'

const of = (bookingId) => `/bookings/${encodeURIComponent(bookingId)}/papers`
const one = (id) => `/vendor-contracts/${encodeURIComponent(id)}`
const withFile = (file, more = {}) => {
  const form = new FormData()
  form.append('file', file)
  Object.entries(more).forEach(([key, value]) => value && form.append(key, value))
  return form
}

/** Contracts and annexes of one booking (VD-43). Every change answers with all of them. */
export const bookingPapersService = {
  of: (bookingId) => api.get(of(bookingId)),
  create: (bookingId, details) => api.post(of(bookingId), details),
  attach: (id, file) => api.post(`${one(id)}/file`, withFile(file)),
  send: (id) => api.post(`${one(id)}/send`, {}),
  sign: (id, file, on, note) => api.post(`${one(id)}/sign`, withFile(file, { on, note })),
  end: (id, note) => api.post(`${one(id)}/end`, { note }),
  remove: (id) => api.del(one(id)),
  download: (id, signed) => api.get(`${one(id)}/file`, { params: { signed }, responseType: 'blob' }),
}
