import { ref } from 'vue'
import { getErrorMessage } from '@/services/apiError'
import { typedHere } from '@/utils/staleForm'

/**
 * Keeps a profile form from saving over a newer version (VST-01).
 *
 * @param form  () => the form's own values, read and written in place
 * @param read  () => a promise: reads the saved profile and fills the form, calling `filled`
 * @param words (key, value) => a value as people read it
 * @param label (key) => the field's name
 */
export function useProfileVersion({ form, read, words, label }) {
  const stale = ref(false)
  const busy = ref(false)
  const typed = ref([])
  const problem = ref('')
  let version = null
  let base = {}
  const copy = (value) => JSON.parse(JSON.stringify(value ?? {}))

  /** The form holds this version now. */
  function filled(now) {
    version = now ?? null
    base = copy(form())
  }

  /** @returns whether the error was a newer version, and so needs no other message */
  function refused(error) {
    stale.value = error?.errorCode === 'CONFLICT_PROFILE_CHANGED'
    return stale.value
  }

  async function reload() {
    const mine = copy(form())
    const before = base
    busy.value = true
    problem.value = ''
    try {
      await read()
      const theirs = copy(form())
      typed.value = typedHere(before, mine, theirs).map((key) => ({
        key, label: label(key), mine: words(key, mine[key]), theirs: words(key, theirs[key]), value: mine[key],
      }))
      stale.value = false
    } catch (error) {
      problem.value = getErrorMessage(error)
    } finally {
      busy.value = false
    }
  }

  function use(key) {
    const one = typed.value.find((item) => item.key === key)
    if (!one) return
    form()[key] = one.value
    typed.value = typed.value.filter((item) => item !== one)
  }

  return { stale, busy, typed, problem, filled, refused, reload, use, dismiss: () => { typed.value = [] }, current: () => version }
}
