/**
 * What stands in the way of a term, read from the server's refusal (AG-60).
 *
 * @returns {{id: string, reason: 'ORGANIZER'|'PLACE'|'VENDOR'|'ABSENCE', day: string, from: string, untilDay: string, until: string, event: string}[]}
 *   empty when the save was refused for something else
 */
export function clashesOf(error) {
  if (error?.errorCode !== 'BR_SCHEDULE_OVERLAP') return []
  return Object.entries(error.validationErrors ?? {}).map(([id, told]) => {
    const [reason, from, until, ...event] = told.split('|')
    return { id, reason, day: from.slice(0, 10), from: from.slice(11, 16), untilDay: until.slice(0, 10), until: until.slice(11, 16), event: event.join('|') }
  })
}
