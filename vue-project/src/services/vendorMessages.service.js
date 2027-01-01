import { api } from '@/services/api'
import { unwrap } from '@/services/vendorWorkspace.service'

const at = (id) => encodeURIComponent(id)
const words = '/vendor-portal/message-templates'
const ready = (inquiryId) => `/vendor-portal/inbox/${at(inquiryId)}/ready-messages`
const list = async (answer) => unwrap(await answer) ?? []

/** Ready wording, one message filled in for a client, and those that wait for their moment (VD-62). */
export const vendorMessagesService = {
  sheets: () => list(api.get(words)),
  write: (kind, lang, body) => list(api.put(`${words}/${kind}/${lang}`, { body })),
  drop: (kind, lang) => list(api.del(`${words}/${kind}/${lang}`)),

  of: (inquiryId) => list(api.get(ready(inquiryId))),
  prepare: async (inquiryId, kind, lang) => unwrap(await api.get(`${ready(inquiryId)}/${kind}`, { params: { lang } })),
  /** @param {string|null} sendAt null for now */
  send: (inquiryId, kind, body, sendAt) => list(api.post(`${ready(inquiryId)}/${kind}`, { body, sendAt })),
  callOff: (inquiryId, id) => list(api.del(`${ready(inquiryId)}/${at(id)}`)),
}
