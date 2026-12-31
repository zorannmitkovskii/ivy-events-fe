import { api } from '@/services/api'

/** Conversations with a client, from either side: the same calls, each through its own door (AG-78). */
const at = (id) => encodeURIComponent(id)

function words(body, file) {
  const form = new FormData()
  form.append('body', body)
  if (file) form.append('file', file)
  return form
}

const side = (talk) => ({
  open: (id) => api.get(talk(id)),
  say: (id, body, file) => api.post(`${talk(id)}/messages`, words(body, file)),
  seen: (id, messageId) => api.put(`${talk(id)}/seen/${at(messageId)}`, {}),
  file: (id, messageId) => api.get(`${talk(id)}/files/${at(messageId)}`, { responseType: 'blob' }),
})

export const agencyTalks = {
  ...side((id) => `/crm/client-talks/${at(id)}`),
  of: (clientId) => api.get(`/crm/clients/${at(clientId)}/talks`),
  /** @param {{people: string[], kind: 'OFFER'|'CONTRACT'|'PROGRAMME', itemId: ?string, body: string}} request */
  start: (clientId, request) => api.post(`/crm/clients/${at(clientId)}/talks`, request),
  remove: (id, spaceId) => api.del(`/crm/client-talks/${at(id)}/people/${at(spaceId)}`),
}

export const spaceTalks = (spaceId) => ({
  ...side((id) => `/client-spaces/${at(spaceId)}/talks/${at(id)}`),
  all: () => api.get(`/client-spaces/${at(spaceId)}/talks`),
})
