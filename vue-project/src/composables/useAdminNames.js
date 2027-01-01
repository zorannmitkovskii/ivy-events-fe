import { useI18n } from 'vue-i18n'

/**
 * The admin's words for what the API sends as codes, and its dates (AD-12).
 *
 * <p>Only the drawing: filters, requests and the CSV keep the codes. One
 * package has one name here, in a payment, on an account and in the price list.
 * A code nobody has named yet is written out rather than left blank.
 */

/** NEW_KIND → "New kind"; anything that is not a code is somebody's own words. */
export function readable(value) {
  const text = String(value ?? '').trim()
  if (!text) return '—'
  if (!/^[A-Z][A-Z0-9_]+$/.test(text)) return text
  const words = text.toLowerCase().replaceAll('_', ' ')
  return words[0].toUpperCase() + words.slice(1)
}

const written = (locale, { year, month, day }) => [day, month, year].join(locale === 'en' ? '/' : '.')

/** A day without a time: never moved by a time zone. 2026-02-24 → 24.02.2026 */
export function dayText(value, locale) {
  const [, year, month, day] = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value ?? '')) ?? []
  return year ? written(locale, { year, month, day }) : '—'
}

function skopjeParts(value) {
  if (!value) return null
  const text = String(value)
  // The server's plain times are UTC; read without a zone they would be the reader's own.
  const date = new Date(/T.*(Z|[+-]\d{2}:?\d{2})$/.test(text) ? text : `${text.slice(0, 19)}Z`)
  if (Number.isNaN(date.getTime())) return null
  return Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Skopje', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(date).map((part) => [part.type, part.value]))
}

/** A moment, in Skopje: 24.02.2026, 13:05 */
export function momentText(value, locale, { seconds = false } = {}) {
  const parts = skopjeParts(value)
  return parts ? `${written(locale, parts)}, ${parts.hour}:${parts.minute}${seconds ? `:${parts.second}` : ''}` : '—'
}

/** The Skopje day a moment fell on, where the hour says nothing. */
export function momentDayText(value, locale) {
  const parts = skopjeParts(value)
  return parts ? written(locale, parts) : '—'
}

export function useAdminNames() {
  const { t, te, locale } = useI18n()
  const named = (group, code) => (code && te(`${group}.${code}`) ? t(`${group}.${code}`) : readable(code))

  /** "VENDOR_PLAN:BASIC:YEAR", "AGENCY_PLAN:MONTH": whose plan, and for how long. */
  const packageName = (code) => {
    const [, whose, kind, period] = /^(VENDOR|AGENCY)_PLAN:(?:(BASIC|FEATURED):)?(MONTH|YEAR)$/.exec(code ?? '') ?? []
    if (!whose) return named('adminRevenue.packages', code)
    return `${t(`adminBilling.plan.${kind === 'FEATURED' ? kind : whose}`)}, ${t(`vendorPlan.period.${period}`).toLowerCase()}`
  }

  return {
    packageName,
    packageNames: (codes) => (codes?.length ? codes.map(packageName).join(', ') : '—'),
    kindName: (code) => named('eventTypes', code),
    eventStatus: (code) => named('adminNames.eventStatus', code),
    packageStatus: (code) => named('adminNames.packageStatus', code),
    sourceName: (code) => named('marketingSend.source', code),
    roleName: (code) => named('userDirectory.roleLabels', code),
    day: (value) => dayText(value, locale.value),
    moment: (value, options) => momentText(value, locale.value, options),
    momentDay: (value) => momentDayText(value, locale.value),
  }
}
