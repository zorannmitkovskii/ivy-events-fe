import publicApi from '@/services/backendApi'
import { api } from '@/services/api'
import { withVerifiedEmail } from '@/composables/useEmailVerification'

/** "Save the Date" pages (TD-19). Guests open one without an account. */
const unwrap = (body) => (body && typeof body === 'object' && 'data' in body ? body.data : body)
const OWN = '/save-the-dates'
const one = (id) => `${OWN}/${encodeURIComponent(id)}`

export const saveTheDateService = {
  /** `[{ id, code, design, firstName, secondName, date, city, message, lang, reminders, blocked, open, eventId, eventStatus }]` */
  async mine() {
    return unwrap(await api.get(OWN))
  },
  async create(form, clientRequestId) {
    return unwrap(await withVerifiedEmail(() => api.post(OWN, { ...form, clientRequestId })))
  },
  async update(id, form) {
    return unwrap(await api.put(one(id), form))
  },
  async remove(id) {
    await api.del(one(id))
  },
  /** Makes the invitation, or joins the page to the event given. */
  async toInvitation(id, eventId = null) {
    return unwrap(await api.post(`${one(id)}/invitation`, { eventId }))
  },
  /** `{ invitationUrl }` once the invitation is out, the page otherwise. */
  async open(code) {
    return unwrap((await publicApi.get(`/public/save-the-dates/${encodeURIComponent(code)}`)).data)
  },
  async mailOff(token) {
    await publicApi.post('/public/save-the-dates/mail-off', { token })
  },
  // ── admin ──────────────────────────────────────────────────────────────
  /** `{ numbers: { made, toInvitation, paid }, pages }` */
  async list({ q = '', page = 0, size = 25 } = {}) {
    return unwrap(await api.get('/admin/save-the-dates', { params: { q, page, size } }))
  },
  async block(id, blocked) {
    return unwrap(await api.put(`/admin/save-the-dates/${encodeURIComponent(id)}`, { blocked }))
  },
}
