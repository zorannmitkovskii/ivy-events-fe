import { dayText } from '@/composables/useAdminNames'

/** `12.09.2027, 18:00–02:00`, or only the day when the whole of it is taken. */
export function bookingTerm({ date, from, to }, locale) {
  if (!date) return ''
  const hours = [from, to].filter(Boolean).map((time) => time.slice(0, 5)).join('–')
  return hours ? `${dayText(date, locale)}, ${hours}` : dayText(date, locale)
}
