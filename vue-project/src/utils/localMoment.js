/** Between a moment and what `<input type="datetime-local">` reads: the reader's own clock, no seconds. */
export function toLocalInput(value) {
  const moment = value ? new Date(value) : null
  if (!moment || Number.isNaN(moment.getTime())) return ''
  const pad = (number) => String(number).padStart(2, '0')
  return `${moment.getFullYear()}-${pad(moment.getMonth() + 1)}-${pad(moment.getDate())}T${pad(moment.getHours())}:${pad(moment.getMinutes())}`
}

export const fromLocalInput = (value) => (value ? new Date(value).toISOString() : null)
