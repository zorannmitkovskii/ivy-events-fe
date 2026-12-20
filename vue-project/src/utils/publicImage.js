import { baseUrl } from '@/services/baseUrl'

/**
 * Where an uploaded image is served: the backend's image proxy, at
 * `<api host>/public/images/<key>`.
 *
 * <p>Two ways this went wrong on production:
 * - the server hands out "/public/images/…" without a host, and the page read
 *   it from its own origin, which answers with the app's HTML, so every design
 *   card fell back to a letter;
 * - pages that built the URL from a key put it under `/v1/api` (404) and
 *   encoded the key's slashes as `%2F` (400).
 */
const MARK = '/public/images/'

const encodeKey = (key) => String(key).split('/').map(encodeURIComponent).join('/')

/** A proxy URL, relative or on another host, or a bare storage key → its URL. */
export function publicImageUrl(value) {
  if (!value) return ''
  const s = String(value)
  if (/^(data|blob):/i.test(s)) return s
  const at = s.indexOf(MARK)
  if (at !== -1) return `${baseUrl}${MARK}${s.slice(at + MARK.length)}`
  if (/^https?:\/\//i.test(s) || s.startsWith('/')) return s
  return `${baseUrl}${MARK}${encodeKey(s)}`
}
