import { api } from '@/services/api'
import { unwrap } from '@/services/vendorWorkspace.service'

const AT = '/vendor-portal/agencies'
const one = (id) => `${AT}/${encodeURIComponent(id)}`
const list = async (answer) => unwrap(await answer) || []

/** The agencies a vendor works with on Ivy (VD-46). Every change answers with the whole list. */
export const vendorAgenciesService = {
  list: () => list(api.get(AT)),
  answer: (id, accept) => list(api.post(`${one(id)}/answer`, { accept })),
  end: (id) => list(api.post(`${one(id)}/end`)),
}
