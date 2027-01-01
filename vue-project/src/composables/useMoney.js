import { useI18n } from 'vue-i18n'

/** A sum in the page's language, the same as in the copied list and the file (AD-01). */
export function useMoney() {
  const { locale } = useI18n()

  function money(amount, currency) {
    if (amount == null) return '—'
    try {
      return new Intl.NumberFormat(locale.value, {
        style: 'currency',
        currency: currency || 'MKD',
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      }).format(amount)
    } catch {
      return `${amount} ${currency || ''}`.trim()
    }
  }

  return { money }
}
