import publicApi from '@/services/backendApi'
import { api } from '@/services/api'
import { baseUrl } from '@/services/baseUrl'
import { hasRole, isAuthenticated } from '@/services/auth.service'
import { withVerifiedEmail } from '@/composables/useEmailVerification'

/**
 * Gifts (TD-21): an invitation package bought by a friend and used with a code.
 *
 * Buying needs no account, so it goes without a token: an old one would send a
 * visitor to the sign-in page. Only an administrator is sent as one, because
 * the server lets them buy before sales are open.
 */
const isAdmin = () => isAuthenticated() && hasRole('ADMIN')
const unwrap = (body) => (body && typeof body === 'object' && 'data' in body ? body.data : body)
const giftPath = (token) => `/public/gifts/${encodeURIComponent(token)}`
const eventPath = (eventId, what) => `/events/${encodeURIComponent(eventId)}/gift/${what}`

export const giftsService = {
  /** `{ enabled, salesOpen, canBuy, validMonths, packages: [{ type, name, price, currency }] }` */
  async offer() {
    const path = '/public/gifts/offer'
    return unwrap(isAdmin() ? await api.get(path, { baseURL: baseUrl }) : (await publicApi.get(path)).data)
  },

  /** `{ reference, token, redirect: { paymentUrl, fields } }` */
  async checkout(gift) {
    const path = '/public/gifts/checkout'
    return unwrap(isAdmin() ? await api.post(path, gift, { baseURL: baseUrl }) : (await publicApi.post(path, gift)).data)
  },

  async view(token) {
    return unwrap((await publicApi.get(giftPath(token))).data)
  },

  async save(token, changes) {
    return unwrap((await publicApi.put(giftPath(token), changes)).data)
  },

  /** The card as a PDF blob. */
  async card(token) {
    return (await publicApi.get(`${giftPath(token)}/card.pdf`, { responseType: 'blob' })).data
  },

  /** What the gift takes off: `{ codeEndsIn, validUntil, price, covered, due, lost, currency }`. Changes nothing. */
  async check(eventId, request) {
    return unwrap(await api.post(eventPath(eventId, 'check'), request))
  },

  /** `{ paid, reference, redirect }`: published at once, or the bank's form for the difference. */
  async redeem(eventId, request) {
    return unwrap(await withVerifiedEmail(() => api.post(eventPath(eventId, 'redeem'), request)))
  },

  // ── admin ──────────────────────────────────────────────────────────────
  async list({ show = 'ALL', email = '', page = 0, size = 25 } = {}) {
    return unwrap(await api.get('/admin/gifts', { params: { show, email, page, size } }))
  },

  /** @param to BUYER (their link) or COUPLE (the card with the code) */
  async send(giftId, to) {
    return unwrap(await api.post(`/admin/gifts/${encodeURIComponent(giftId)}/send`, { to }))
  },

  /** @param until ISO date, the new last day */
  async extend(giftId, until) {
    return unwrap(await api.post(`/admin/gifts/${encodeURIComponent(giftId)}/extend`, { until }))
  },
}
