import { useI18n } from 'vue-i18n'
import { formatDay } from '@/utils/agencyFormat'

/** What does not work out on a job, in one sentence that names whom it is about. */
export function usePlanWords() {
  const { t, locale } = useI18n()
  const problemText = (problem) => {
    const what = t(`resources.why.${problem.why}`, {
      name: problem.resource ?? '', n: problem.limit ?? 0,
      job: problem.title || t('deals.booking'), date: problem.startsAt ? formatDay(problem.startsAt, locale.value) : '',
    })
    const instead = problem.instead?.length ? `. ${t('resources.instead', { names: problem.instead.map((one) => `${one.name} (${one.maxGuests})`).join(', ') })}` : ''
    return what + instead
  }
  return { problemText }
}
