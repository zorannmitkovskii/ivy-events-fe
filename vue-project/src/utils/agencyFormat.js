/**
 * Small formatters the agency screens share, so the dashboard and the event
 * list print the same date, the same percentage and the same amount.
 */

/** "3 окт 2026" in the page's language. */
export function formatDay(isoDate, locale, { withYear = true } = {}) {
  if (!isoDate) return ''
  const options = { day: 'numeric', month: 'short' }
  if (withYear) options.year = 'numeric'
  return new Date(`${String(isoDate).slice(0, 10)}T12:00:00`).toLocaleDateString(locale, options)
}

/** Whole-number percentage, or null when there is nothing to divide by. */
export function percent(part, whole) {
  if (!whole) return null
  return Math.round((Number(part) * 100) / Number(whole))
}

/** The agency's currency until its settings say otherwise. */
export const DEFAULT_CURRENCY = 'MKD'

/**
 * An amount in the agency's currency, with its symbol, grouped the way the
 * locale groups thousands.
 *
 * <p>Chrome ships no Macedonian locale data, and without it Intl prints US
 * grouping and "MKD" on a Macedonian page. The denar is then spelled out by
 * hand — the same fallback the vendor microsite uses.
 *
 * @param cents two decimals where the amount has them
 */
export function formatMoney(amount, currency = DEFAULT_CURRENCY, locale = 'mk', { cents = false } = {}) {
  const value = Number(amount) || 0
  const digits = cents && !Number.isInteger(value) ? 2 : 0
  const code = currency || DEFAULT_CURRENCY
  try {
    if (code === DEFAULT_CURRENCY && !Intl.NumberFormat.supportedLocalesOf([locale]).length) {
      return `${new Intl.NumberFormat('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value)} ${String(locale).startsWith('sq') ? 'den' : 'ден.'}`
    }
    return new Intl.NumberFormat(locale, { style: 'currency', currency: code, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value)
  } catch {
    return `${value} ${code}`
  }
}

/** "Марија & Филип" shown twice is noise: the client line is dropped when it repeats the name. */
export function clientLine(row) {
  if (!row?.client) return ''
  return row.client.trim() === (row.name || '').trim() ? '' : row.client
}

/** Initials for an avatar: the first letter of the first two words. */
export function initials(name) {
  return (name || '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('')
}

/** Not activated yet: takes no place in the package (AG-39). The server's `planning` decides, not the invitation's status. */
export const isDraftEvent = (row) => (row.planning ? row.planning === 'DRAFT' : row.status === 'DRAFT') && row.status !== 'PENDING'

/** In work: activated, and neither finished nor stopped. The same rule as the server's counts. */
export const isRunningEvent = (row) =>
  (row.planning ? row.planning === 'ACTIVE' : row.status === 'ACTIVE') && !row.cancelled && !['COMPLETED', 'SUSPENDED'].includes(row.status)
