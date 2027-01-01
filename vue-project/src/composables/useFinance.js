import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { getErrorMessage } from '@/services/apiError'
import { formatMoney } from '@/utils/agencyFormat'

/** In cents, so sums of decimals come out whole. */
export const sumOf = (amounts) => amounts.reduce((all, one) => all + Math.round(Number(one || 0) * 100), 0) / 100

/** What the finance screens share: one request at a time, its refusal in the reader's words, and amounts to the cent. */
export function useFinance(show) {
  const { t, te, locale } = useI18n()
  const busy = ref(false)
  const error = ref('')
  /** What the server refused, e.g. `reference.repeated`. */
  const refused = ref('')

  /** True when it went through. */
  async function run(ask, done = show) {
    busy.value = true
    error.value = ''
    refused.value = ''
    try {
      done(await ask())
      return true
    } catch (failure) {
      const [why] = Object.entries(failure?.validationErrors ?? {})
      refused.value = why?.join('.') ?? ''
      const key = `finance.refused.${refused.value}`
      error.value = refused.value && te(key) ? t(key) : getErrorMessage(failure)
      return false
    } finally {
      busy.value = false
    }
  }
  const clear = () => { error.value = ''; refused.value = '' }
  const money = (amount, currency) => (amount == null ? '—' : formatMoney(amount, currency, locale.value, { cents: true }))
  return { busy, error, refused, run, clear, money }
}
