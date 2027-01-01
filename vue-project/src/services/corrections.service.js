import { api } from '@/services/api'

const BASE = '/admin/corrections'
const unwrap = (response) => response?.data ?? response

/** What an administrator puts right about money (AG-19, AG-24). Every change answers with the whole list again. */
export const correctionsService = {
  async view() {
    return unwrap(await api.get(BASE))
  },

  async activate(paymentId) {
    return unwrap(await api.post(`${BASE}/activations/${paymentId}`, {}))
  },

  async addReceipt(receipt) {
    return unwrap(await api.post(`${BASE}/receipts`, receipt))
  },

  async match(id, reference) {
    return unwrap(await api.post(`${BASE}/receipts/${id}/match`, { reference }))
  },

  async close(id, { returned, note }) {
    return unwrap(await api.post(`${BASE}/receipts/${id}/close`, { returned, note }))
  },

  /** A refund already made; no money moves. */
  async refund(paymentId, { amount, reason, providerReference, note }) {
    await api.post(`${BASE}/refunds/${paymentId}`, { amount, reason, providerReference, note })
  },
}
