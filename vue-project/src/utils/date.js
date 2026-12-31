import { formatLocalDate } from './localeDate.js'

export function formatDate(dateStr, locale = 'en-US', options) {
  try {
    const d = typeof dateStr === 'string' ? new Date(dateStr) : dateStr
    if (Number.isNaN(d?.getTime?.())) return ''
    return formatLocalDate(d, locale, options || { year: 'numeric', month: 'short', day: '2-digit' })
  } catch (_) { return '' }
}

export function todayISO() {
  const d = new Date()
  // The day here: midnight in Skopje is still yesterday in UTC.
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * Returns a Date object 6 months from today.
 */
export function getFutureWeddingDate() {
  const d = new Date()
  d.setMonth(d.getMonth() + 6)
  return d
}

/** The locale an invitation language is written in ("mk" → "mk-MK"). */
const DATE_LOCALES = { mk: 'mk-MK', sq: 'sq-AL', en: 'en-US' }
export function dateLocaleOf(lang) {
  return DATE_LOCALES[lang] || DATE_LOCALES[String(lang || '').split(/[-_]/)[0]] || lang || DATE_LOCALES.en
}

/**
 * Formats a date in the invitation's language: "22 јуни 2027",
 * "22 qershor 2027", "June 22, 2027" (TD-07 §11.1).
 */
export function formatWeddingDate(d, locale = 'en-US') {
  return formatLocalDate(d, dateLocaleOf(locale), { month: 'long', day: 'numeric', year: 'numeric' })
}

/**
 * With the weekday: "вторник, 22 јуни 2027", "e martë, 22 qershor 2027",
 * "Tuesday, June 22, 2027".
 */
export function formatWeddingDateFull(d, locale = 'en-US') {
  return formatLocalDate(d, dateLocaleOf(locale), { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
}

/**
 * Builds a local ISO string like "2026-09-01T16:00:00" (no TZ offset).
 */
export function toLocalISO(d, time = '16:00:00') {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}T${time}`
}

/**
 * Returns a formatted date 1 month before the given date.
 */
export function formatRsvpDeadline(weddingDate, locale = 'en-US') {
  const d = new Date(weddingDate)
  d.setMonth(d.getMonth() - 1)
  return formatWeddingDate(d, locale)
}

/**
 * "3 окт 2026" with the month from our own texts: a browser without Macedonian
 * data would print it in English.
 */
export function shortDay(iso, t) {
  const [year, month, day] = String(iso || "").slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return "";
  return `${day} ${t(`months.short[${month - 1}]`)} ${year}`;
}
