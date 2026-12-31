import { DEFAULT_TIMEZONE, rsvpDeadlineProblem, zonedWallClockToEpoch } from '@/utils/eventBasics'

/**
 * What a guest is told above the reply form, and whether it still takes a reply (US-08).
 * Late is not closed: the reply arrives, only the hosts may have counted already.
 *
 * @param {{ over?: boolean, inactive?: boolean, link?: ''|'refused'|'failed', late?: boolean }} state
 * @returns {{ key: string, closed: boolean } | null}
 */
export function rsvpNotice({ over, inactive, link, late }) {
  if (over) return { key: 'invitation.rsvpOver', closed: true }
  if (inactive) return { key: 'invitation.rsvpClosed', closed: true }
  // Typed on the open form, the reply of somebody already on the list could count twice.
  if (link === 'failed') return { key: 'invitation.linkFailed', closed: true }
  if (link === 'refused') return { key: 'invitation.linkRefusedOpen', closed: false }
  if (late) return { key: 'invitation.rsvpLate', closed: false }
  return null
}

const DAY = /^\d{4}-\d{2}-\d{2}/

/** The event's day has ended where the event is. */
export function eventOver(date, timezone, now = Date.now()) {
  const day = DAY.exec(date || '')?.[0]
  return !!day && zonedWallClockToEpoch(day, '23:59', timezone || DEFAULT_TIMEZONE) + 59_999 < now
}

/** The deadline the hosts chose has passed; the date shown without one is only a wish. */
export function repliesLate(deadline, timezone, now = Date.now()) {
  const day = DAY.exec(deadline || '')?.[0]
  return !!day && rsvpDeadlineProblem(day, '', '', timezone || DEFAULT_TIMEZONE, now) === 'past'
}
