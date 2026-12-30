import { getUserId } from '@/services/auth.service'

/**
 * The filters the agency's event list was left with, so that coming back from
 * an event finds the same list (AG-08). In memory only, and only for the person
 * who chose them: a search may hold a client's name.
 */
let left = { userId: '', query: {} }

export function rememberEventsQuery(query) {
  left = { userId: getUserId() || '', query: { ...query } }
}

export function eventsQuery() {
  return left.userId === (getUserId() || '') ? { ...left.query } : {}
}
