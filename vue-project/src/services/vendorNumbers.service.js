import { api } from '@/services/api'
import { unwrap } from '@/services/vendorWorkspace.service'

const asked = async (path, params) => unwrap(await api.get(`/vendor-portal/${path}`, { params }))

/** The signed-in vendor in numbers; every one comes with what it was counted from. */
export const vendorNumbersService = {
  priorities: (day) => asked('priorities', { day }),
}
