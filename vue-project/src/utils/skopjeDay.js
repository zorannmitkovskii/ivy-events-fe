/** The end of a chosen day in Skopje, as an instant: midnight after `YYYY-MM-DD`. */
export function endOfSkopjeDay(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number)
  const next = new Date(Date.UTC(y, m - 1, d + 1))
  // Skopje is UTC+1 in winter and UTC+2 in summer; the server stores an instant.
  const offset = next.toLocaleString('en-US', { timeZone: 'Europe/Skopje', timeZoneName: 'shortOffset' })
  const hours = Number((offset.match(/GMT([+-]\d+)/) || [])[1] || 1)
  return new Date(next.getTime() - hours * 3600 * 1000).toISOString()
}

const LOCALES = { mk: 'mk-MK', sq: 'sq-AL', en: 'en-GB' }

/** 01.02.2027, or with the time: 01.02.2027, 14:30. Always Skopje time. */
export function skopjeDate(iso, locale, withTime = false) {
  if (!iso) return ''
  return new Date(iso).toLocaleString(LOCALES[locale] || 'mk-MK', {
    day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Europe/Skopje',
    ...(withTime ? { hour: '2-digit', minute: '2-digit', hour12: false } : {}),
  })
}

const DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Skopje', year: 'numeric', month: '2-digit', day: '2-digit' })

/** The day a moment falls on in Skopje, "2027-06-12"; wherever the reader's own clock is. */
export const skopjeDay = (value = new Date()) => DAY.format(new Date(value))

/** Another day, counted on the calendar and not in hours. */
export function daysFrom(day, days) {
  const date = new Date(`${day}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

/** Whether something that lasts touches that day; what ends at midnight sharp does not touch the next. */
export function touchesDay(startsAt, endsAt, day) {
  const last = endsAt ? skopjeDay(new Date(endsAt).getTime() - 1) : skopjeDay(startsAt)
  return skopjeDay(startsAt) <= day && last >= day
}
