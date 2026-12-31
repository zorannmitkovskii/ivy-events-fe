import { api } from '@/services/api'

const path = (id) => `/vendor-portal/price-rules/${encodeURIComponent(id)}`

/** When a vendor's own prices differ (VD-37). Every answer is the whole list: `[{ rule, clashes }]`. */
export const RULE_KINDS = ['PRICE', 'TRAVEL', 'MINIMUM']

export const priceRulesService = {
  list: () => api.get('/vendor-portal/price-rules'),
  add: (rule) => api.post('/vendor-portal/price-rules', rule),
  change: (id, rule) => api.put(path(id), rule),
  publish: (id, published = true) => api.post(`${path(id)}/publish`, null, { params: { published } }),
  remove: (id) => api.del(path(id)),
}
