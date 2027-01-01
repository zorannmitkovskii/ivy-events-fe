import { api } from '@/services/api'
import { isTestVisit } from '@/utils/visitSource'

/**
 * Tells the server that a vendor's public page was seen or its form opened (VD-75). Nothing about the visitor is sent,
 * nothing is kept on the device, and a failure is nobody's business on the page.
 */

const said = new Set()

/** From the list of vendors on Ivy, or straight to the address. The router keeps the page before this one. */
export function cameFrom() {
  return /^\/[a-z]{2}\/vendors(\/[^/?]+)?(\?|$)/.test(window.history.state?.back || '') ? 'DIRECTORY' : 'DIRECT'
}

/** @param {'VIEW'|'FORM'} what @param {'DIRECT'|'DIRECTORY'|'MICROSITE'} from */
export function tellSeen(slug, what, from) {
  const key = `${slug}:${what}:${from}`
  if (!slug || said.has(key) || isTestVisit()) return
  said.add(key)
  Promise.resolve(api.post(`/public/vendors/${encodeURIComponent(slug)}/seen`, { what, cameFrom: from })).catch(() => {})
}
