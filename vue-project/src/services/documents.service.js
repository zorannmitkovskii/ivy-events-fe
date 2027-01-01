import { api } from '@/services/api'
import { savePdf } from '@/utils/savePdf'

const BASE = '/admin/documents'
const unwrap = (response) => response?.data ?? response

/** Ivy's documents to firms, for an administrator (AG-21, AG-22). */
export const documentsService = {
  async rules() {
    return unwrap(await api.get(`${BASE}/rules`))
  },

  async saveRules(rules) {
    return unwrap(await api.put(`${BASE}/rules`, rules))
  },

  async view() {
    return unwrap(await api.get(BASE))
  },

  async retry(paymentId) {
    return unwrap(await api.post(`${BASE}/missing/${paymentId}`, {}))
  },

  /** `{ reference, kind, number, issuedOn, amount, file }` */
  async upload(given) {
    const body = new FormData()
    for (const [name, value] of Object.entries(given)) if (value !== '' && value != null) body.append(name, value)
    return unwrap(await api.post(BASE, body))
  },

  download(document) {
    return savePdf(`${BASE}/${document.id}/pdf`, `${document.number.replace(/[^\p{L}\d-]+/gu, '-')}.pdf`)
  },
}
