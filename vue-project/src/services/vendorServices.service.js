import { api } from '@/services/api'

/** What the caller's own business offers (VD-09). Every answer is the whole list. */
export const BASES = ['FIXED', 'HOUR', 'PERSON', 'PIECE', 'AGREEMENT']

export const vendorServicesService = {
  list: () => api.get('/vendor-portal/services'),
  add: (service) => api.post('/vendor-portal/services', service),
  change: (id, service) => api.put(`/vendor-portal/services/${encodeURIComponent(id)}`, service),
  archive: (id, archived = true) =>
    api.post(`/vendor-portal/services/${encodeURIComponent(id)}/archive`, null, { params: { archived } }),
}
