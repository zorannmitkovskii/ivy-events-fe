import { getUserId } from '@/services/auth.service'

/**
 * How one of the agency's screens was left, so that coming back to it finds the
 * same: the event list's filters (AG-08), the calendar's period (AG-59). In
 * memory only, and only for the person who chose them: a search may hold a
 * client's name.
 */
function leftQuery() {
  let left = { userId: '', query: {} }
  return {
    remember(query) {
      left = { userId: getUserId() || '', query: { ...query } }
    },
    recall: () => (left.userId === (getUserId() || '') ? { ...left.query } : {}),
  }
}

export const { remember: rememberEventsQuery, recall: eventsQuery } = leftQuery()
export const { remember: rememberCalendarQuery, recall: calendarQuery } = leftQuery()
