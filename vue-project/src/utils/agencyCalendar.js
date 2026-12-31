import { dayKey, dayOf } from '@/utils/monthGrid'

/**
 * The agency's calendar (AG-59): which records are shown, and on which days.
 *
 * <p>Days are `YYYY-MM-DD` as the server gives them, already in the agency's
 * zone; compared as text they never pass through the reader's own clock.
 */
export const KINDS = ['EVENT', 'TASK', 'BOOKING', 'MEETING', 'PAYMENT']
export const DEADLINES = ['overdue', 'week', 'risk']
/** What has to be done by its day, and can be late. */
const WITH_DEADLINE = ['TASK', 'PAYMENT']
export const WEEK_DAYS = 7

export function plusDays(key, days) {
  const day = dayOf(key)
  return dayKey(new Date(day.getFullYear(), day.getMonth(), day.getDate() + days))
}

/** A record's own identity: it is one, however many days it is drawn on. */
export const keyOf = (entry) => `${entry.kind}-${entry.id}`

/** On at any time between the two days, both included. */
export const isWithin = (entry, first, last) => entry.from <= last && entry.until >= first
export const isDeadline = (entry) => WITH_DEADLINE.includes(entry.kind) && !entry.done

/**
 * The records left by the filters. A hidden draft takes its deadlines and
 * appointments with it, so no figure counts what the screen does not show.
 *
 * @param events  the calendar's events, by id
 * @param filters { kind, eventId, person, due, drafts }
 */
export function visible(entries, events, filters, { today, riskWindowDays }) {
  const until = { week: plusDays(today, WEEK_DAYS - 1), risk: plusDays(today, riskWindowDays) }[filters.due]
  return entries.filter((entry) => {
    if (!filters.drafts && events.get(entry.eventId)?.draft) return false
    if (filters.kind && entry.kind !== filters.kind) return false
    if (filters.eventId && entry.eventId !== filters.eventId) return false
    if (filters.person && entry.person?.id !== filters.person) return false
    if (filters.due === 'overdue') return entry.overdue
    return !filters.due || (isDeadline(entry) && isWithin(entry, today, until))
  })
}
