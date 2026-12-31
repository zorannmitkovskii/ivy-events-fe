import { api } from '@/services/api'
import { unwrap } from '@/services/vendorWorkspace.service'

const at = (id) => encodeURIComponent(id)

/** Who is on a vendor's team, who is invited, and what each of them works on (VD-50, VD-51). */
export const vendorTeamService = {
  invites: async () => unwrap(await api.get('/vendor-portal/invites')) ?? [],
  invite: async (email, role) => unwrap(await api.post('/vendor-portal/invites', { email, role })),
  revoke: (id) => api.del(`/vendor-portal/invites/${at(id)}`),
  preview: async (token) => unwrap(await api.get(`/public/vendor-invites/${at(token)}`)),
  accept: async (token) => unwrap(await api.post('/vendor-invites/accept', { token })),

  /** Which person on the vendor's list an account is. */
  link: async (resourceId, userId) => unwrap(await api.put(`/vendor-portal/resources/${at(resourceId)}/member`, { userId })),
  mine: async () => unwrap(await api.get('/vendor-portal/my-work')),
}

export const vendorInviteLink = (token, lang = 'mk') => `${window.location.origin}/${lang}/vendor-invite?token=${at(token)}`
