/**
 * The kinds of event the server knows (EventTypeCode), without the gallery,
 * which is sold rather than planned. The labels are under `eventTypes`.
 */
export const EVENT_TYPES = Object.freeze([
  'WEDDING', 'ENGAGEMENT', 'BIRTHDAY_ADULT', 'BIRTHDAY_CHILD', 'CORPORATE', 'BABY_SHOWER', 'GRADUATION', 'PROM', 'OTHER',
])

/** The same, as the coarser categories an event is made with. */
export const PLANNED_CATEGORIES = Object.freeze([
  'WEDDING', 'ENGAGEMENT', 'BIRTHDAY', 'CORPORATE', 'BABY_SHOWER', 'GRADUATION', 'PROM', 'OTHER',
])
