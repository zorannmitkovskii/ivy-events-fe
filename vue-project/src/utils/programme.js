/**
 * The day's programme in minutes (AG-103).
 *
 * <p>A line says when it starts, sometimes when it ends, and whether it starts
 * after midnight; an end before the start goes on past midnight.
 */
const DAY = 24 * 60
/** How long an activity with no end lasts when it is moved and nothing follows it. */
const UNKNOWN = 30

const minutes = (time) => {
  const [, h, m] = /^(\d{1,2}):(\d{2})/.exec(time || '') ?? []
  return h === undefined ? null : Number(h) * 60 + Number(m)
}

const clock = (value) => {
  const inDay = value % DAY
  return `${String(Math.floor(inDay / 60)).padStart(2, '0')}:${String(inDay % 60).padStart(2, '0')}`
}

/** `{ from, to }` from the midnight the event's day begins with; `to` is null when no end is known. */
export function spanOf(line) {
  const start = minutes(line.startsAt)
  if (start === null) return null
  const from = start + (line.nextDay ? DAY : 0)
  const end = minutes(line.endsAt)
  if (end === null) return { from, to: null }
  return { from, to: end + (line.nextDay ? DAY : 0) + (end <= start ? DAY : 0) }
}

export const byTime = (a, b) => (spanOf(a)?.from ?? -1) - (spanOf(b)?.from ?? -1)

const meet = (a, b) => a.from < (b.to ?? b.from + 1) && b.from < (a.to ?? a.from + 1)

const same = (a, b) => Boolean(a && b) && a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase()

/**
 * Activities at the same time that need the same person, place or vendor, or
 * that both ask for the guests. Others at the same time are simply parallel.
 */
export function overlaps(lines) {
  const found = []
  lines.forEach((a, i) => {
    const first = spanOf(a)
    if (!first) return
    lines.slice(i + 1).forEach((b) => {
      const second = spanOf(b)
      if (!second || !meet(first, second)) return
      for (const kind of ['responsible', 'space', 'vendor']) {
        if (same(a[kind], b[kind])) found.push({ kind, value: a[kind].trim(), a, b })
      }
      if (a.visibility !== 'TEAM' && b.visibility !== 'TEAM') found.push({ kind: 'guests', value: '', a, b })
    })
  })
  return found
}

/**
 * The times a new order gives. The part of the day that was rearranged begins
 * when it did before; each activity keeps its length and each pause its place.
 *
 * @param lines in their order now
 * @param ids the same lines in the order asked for
 * @returns every line with its new times, `was` and `changed`
 */
export function retimed(lines, ids) {
  const byId = new Map(lines.map((line) => [line.id, line]))
  const next = ids.map((id) => byId.get(id))
  const first = next.findIndex((line, i) => line !== lines[i])
  const plain = (line) => ({ ...line, was: line.startsAt, changed: false })
  if (first < 0) return lines.map(plain)
  let last = lines.length - 1
  while (next[last] === lines[last]) last--

  const spans = lines.map(spanOf)
  const lengths = new Map(lines.map((line, i) => {
    const { from, to } = spans[i]
    return [line.id, Math.max(0, (to ?? spans[i + 1]?.from ?? from + UNKNOWN) - from)]
  }))
  const pause = (i) => Math.max(0, spans[i + 1].from - spans[i].from - lengths.get(lines[i].id))

  let at = spans[first].from
  return next.map((line, i) => {
    if (i < first || i > last) return plain(line)
    const start = at
    at += lengths.get(line.id) + (i < last ? pause(i) : 0)
    const moved = {
      ...line,
      was: line.startsAt,
      startsAt: clock(start),
      endsAt: line.endsAt ? clock(start + lengths.get(line.id)) : null,
      nextDay: start >= DAY,
    }
    return { ...moved, changed: moved.startsAt !== line.startsAt || moved.nextDay !== line.nextDay }
  })
}
