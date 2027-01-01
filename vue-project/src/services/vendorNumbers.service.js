import { api } from '@/services/api'
import { unwrap } from '@/services/vendorWorkspace.service'

const asked = async (path, params) => unwrap(await api.get(`/vendor-portal/${path}`, { params }))

/** The signed-in vendor in numbers; every one comes with what it was counted from. */
export const vendorNumbersService = {
  priorities: (day) => asked('priorities', { day }),
  /** @param by RECEIVED by the day the request came, REALISED by the day of the work */
  path: (from, to, by) => asked('insights/path', { from, to, by }),
  /** @param {{ inquiryId?: string, kind?: string, page?: number }} what */
  history: (what) => asked('history', what),
  /** What the public profile brought, by where the visitor came from. */
  reach: (from, to) => asked('insights/reach', { from, to }),
  capacity: (from, to) => asked('insights/capacity', { from, to }),
  results: (from, to) => asked('insights/results', { from, to }),
  resultsFile: (from, to) => api.get('/vendor-portal/insights/results.csv', { params: { from, to }, responseType: 'blob' }),
}
