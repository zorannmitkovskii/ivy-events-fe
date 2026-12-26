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
