const DAYS_IN_WEEK = 7
const WEEKS_SHOWN = 6

/** `YYYY-MM-DD` of the date as the reader's clock shows it; `toISOString` would give the day in UTC. */
export function dayKey(date) {
  const two = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
}

/** A date from `YYYY-MM-DD`, at local midnight. */
export function dayOf(key) {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(year, month - 1, day)
}

/** Six weeks from the Monday on or before the first of the month. */
export function monthGrid(first) {
  const fromMonday = (first.getDay() + 6) % DAYS_IN_WEEK
  return Array.from({ length: DAYS_IN_WEEK * WEEKS_SHOWN }, (_, i) => {
    const date = new Date(first.getFullYear(), first.getMonth(), 1 - fromMonday + i)
    return { key: dayKey(date), day: date.getDate(), inMonth: date.getMonth() === first.getMonth() }
  })
}
