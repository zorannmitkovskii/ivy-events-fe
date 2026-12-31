import { useI18n } from 'vue-i18n'
import { formatDay } from '@/utils/agencyFormat.js'

/** 5 January 2026 was a Monday, day 1 of the server's week. */
const MONDAY = Date.UTC(2026, 0, 5)

/** When and where a price rule holds, in words (VD-37). */
export function useRuleWords() {
  const { t, locale } = useI18n()

  const dayName = (day, length = 'short') =>
    new Date(MONDAY + (day - 1) * 86400000).toLocaleDateString(locale.value, { weekday: length, timeZone: 'UTC' })

  function periodOf({ from, to }) {
    const say = (day) => formatDay(day, locale.value)
    if (from && to) return `${say(from)} – ${say(to)}`
    if (from) return t('priceRules.since', { day: say(from) })
    return to ? t('priceRules.until', { day: say(to) }) : ''
  }

  const whenOf = (rule) => [periodOf(rule), rule.weekdays?.map((day) => dayName(day)).join(', '), rule.places?.join(', ')]
    .filter(Boolean).join(' · ') || t('priceRules.always')

  return { dayName, whenOf }
}
