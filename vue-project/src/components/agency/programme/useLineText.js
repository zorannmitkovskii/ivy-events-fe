import { useI18n } from 'vue-i18n'

/** How a line of the programme is named and timed, the same on the screen and on paper (AG-103). */
export function useLineText() {
  const { t, te } = useI18n()
  const typeOf = (line) => (line.type && te(`agenda.types.${line.type}`) ? t(`agenda.types.${line.type}`) : '')
  return {
    typeOf,
    nameOf: (line) => typeOf(line) || line.title || '—',
    /** Beside a name taken from its kind, what was written about it. */
    moreOf: (line) => (typeOf(line) ? line.title : ''),
    timeOf: (line) => [line.startsAt, line.endsAt].filter(Boolean).join('–') || '—',
    pastMidnight: (line) => line.nextDay || Boolean(line.endsAt && line.endsAt < line.startsAt),
  }
}
