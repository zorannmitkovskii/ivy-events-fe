import { api } from '@/services/api'

/** What an agency shares with one person at a client: the agency's side, and that person's own (AG-75, AG-76). */
const one = (id) => `/crm/client-spaces/${encodeURIComponent(id)}`
const mine = (id) => `/client-spaces/${encodeURIComponent(id)}`

export const clientSpacesService = {
  of: (clientId) => api.get(`/crm/clients/${encodeURIComponent(clientId)}/spaces`),
  /** @param {{eventId: ?string, leadId: ?string, email: string, name: ?string, level: 'VIEW'|'DECIDE', until: ?string}} request */
  invite: (clientId, request) => api.post(`/crm/clients/${encodeURIComponent(clientId)}/spaces`, request),
  inviteAgain: (id) => api.post(`${one(id)}/invite`, {}),
  change: (id, request) => api.put(one(id), request),
  close: (id) => api.del(one(id)),
  desk: (id) => api.get(one(id)),
  /** As the client would see it; shares nothing. @param {{kind: string, id: string}[]} items */
  preview: (id, items) => api.post(`${one(id)}/preview`, { items }),
  share: (id, items) => api.put(`${one(id)}/shared`, { items }),

  mine: () => api.get('/client-spaces'),
  open: (id) => api.get(mine(id)),
  document: (id, documentId, signed) => api.get(`${mine(id)}/documents/${encodeURIComponent(documentId)}`, { params: { signed }, responseType: 'blob' }),
  offerPdf: (id, offerId) => api.get(`${mine(id)}/offers/${encodeURIComponent(offerId)}/pdf`, { responseType: 'blob' }),
  acceptOffer: (id, offerId) => api.post(`${mine(id)}/offers/${encodeURIComponent(offerId)}/accept`, {}),
  returnOffer: (id, offerId, comment) => api.post(`${mine(id)}/offers/${encodeURIComponent(offerId)}/return`, { comment }),
  /** @param {{name: string, status: ?string, tableId: ?string, note: ?string}} wish the guest as the client would have them */
  askGuest: (id, guestId, wish) => api.post(`${mine(id)}/guests/${encodeURIComponent(guestId)}/changes`, wish),
  withdrawGuest: (id, changeId) => api.del(`${mine(id)}/guest-changes/${encodeURIComponent(changeId)}`),
  file: (id, versionId) => api.get(`${mine(id)}/files/${encodeURIComponent(versionId)}`, { responseType: 'blob' }),
  acceptPrice: (id, version) => api.post(`${mine(id)}/price/${encodeURIComponent(version)}/accept`, {}),
  invoice: (id, invoiceId) => api.get(`${mine(id)}/invoices/${encodeURIComponent(invoiceId)}`, { responseType: 'blob' }),
  exportPayments: (id) => api.get(`${mine(id)}/payments/export`, { responseType: 'blob' }),
  decide: (id, requestId, approve, comment) => api.post(`${mine(id)}/approvals/${encodeURIComponent(requestId)}/decision`, { approve, comment }),
}
