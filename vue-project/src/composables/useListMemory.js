import { useRoute, useRouter } from 'vue-router'
import { decodeJwtPayload } from '@/services/jwt'

/**
 * Where an administrator left a list (AUI-04): the card, the filters and the
 * page, per screen. They are in the address, so a reload and Back keep them,
 * and in this tab's session, so the menu leads back to them too.
 *
 * <p>What was searched for is often somebody's name or e-mail: it is kept in
 * the session only and never written in the address. Another account, or the
 * same one with other roles, starts from nothing.
 *
 * @param keys the query parameters that are this list's own
 */
export function useListMemory(keys) {
  const route = useRoute()
  const router = useRouter()
  const key = `admin-list:${String(route?.name ?? route?.path ?? '')}`

  const compact = (values) => Object.fromEntries(keys.filter((one) => values?.[one]).map((one) => [one, String(values[one])]))
  const text = (value) => (typeof value === 'string' ? value : '')

  const address = compact(Object.fromEntries(keys.map((one) => [one, text(route?.query?.[one])])))
  const held = read(key)
  const mine = held && (!Object.keys(address).length || JSON.stringify(address) === JSON.stringify(held.filters))
  /** What to open with. A link that names its own filters is followed as it is. */
  const start = mine ? { ...held.filters, q: held.q } : { ...address, q: '' }
  // An older link may still carry the search; it is used once and then leaves the address.
  if (text(route?.query?.q)) start.q = route.query.q

  /** @param filters as above; a default is left empty, so a plain address stays plain */
  function keep(filters, q = '') {
    const safe = compact(filters)
    write(key, { owner: owner(), filters: safe, q: q.trim() })
    if (!router?.replace) return
    const rest = Object.fromEntries(Object.entries(route.query).filter(([one]) => one !== 'q' && !keys.includes(one)))
    router.replace({ query: { ...rest, ...safe } })?.catch?.(() => {})
  }

  return { start, keep }
}

function owner() {
  try {
    const claims = decodeJwtPayload(localStorage.getItem('access_token'))
    return [claims?.sub, ...[...(claims?.realm_access?.roles ?? [])].sort()].join('|')
  } catch {
    return ''
  }
}

function read(key) {
  try {
    const held = JSON.parse(sessionStorage.getItem(key))
    return held?.owner === owner() ? held : null
  } catch {
    return null
  }
}

function write(key, value) {
  try { sessionStorage.setItem(key, JSON.stringify(value)) } catch { /* no storage: the address still holds the filters */ }
}
