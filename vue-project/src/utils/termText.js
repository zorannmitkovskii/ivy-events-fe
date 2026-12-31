import { momentText } from '@/composables/useAdminNames'

/** "12 јуни 2027, 16:00 – 23:00", with the second day named when it runs past midnight. */
export function termText(startsAt, endsAt, locale) {
  const start = momentText(startsAt, locale)
  if (!endsAt) return start
  const end = momentText(endsAt, locale)
  const day = (text) => text.slice(0, text.lastIndexOf(','))
  return `${start} – ${day(start) === day(end) ? end.slice(end.lastIndexOf(',') + 2) : end}`
}
