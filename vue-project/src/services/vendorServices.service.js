import { api } from '@/services/api'

/** What the caller's own business offers (VD-09). Every answer is the whole list. */
export const BASES = ['FIXED', 'HOUR', 'PERSON', 'PORTION', 'KILOGRAM', 'PIECE', 'AGREEMENT']

export const vendorServicesService = {
  /** The same list for whoever writes the offers, without the archived. */
  priceList: () => api.get('/vendor-portal/price-list'),
  /** What it costs for one job: `{ quantity, extras: [{ name, quantity }], day, city }`. */
  price: (id, ask) => api.post(`/vendor-portal/price-list/${encodeURIComponent(id)}/price`, ask),
  list: () => api.get('/vendor-portal/services'),
  add: (service) => api.post('/vendor-portal/services', service),
  change: (id, service) => api.put(`/vendor-portal/services/${encodeURIComponent(id)}`, service),
  archive: (id, archived = true) =>
    api.post(`/vendor-portal/services/${encodeURIComponent(id)}/archive`, null, { params: { archived } }),
}
