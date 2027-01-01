import { ref } from 'vue'
import { getUserId } from '@/services/auth.service'

/** What was pressed without a connection, kept on this phone for the person who pressed it (VD-54). */
export function useUnsentMarks(bookingId) {
  const key = `ivy-job-marks:${getUserId() || ''}:${bookingId}`
  const read = () => {
    try {
      const kept = JSON.parse(localStorage.getItem(key) || '[]')
      return Array.isArray(kept) ? kept : []
    } catch {
      return []
    }
  }
  const unsent = ref(read())

  /** @returns {boolean} false when this browser keeps nothing: the press is then only on the screen */
  function keep(marks) {
    unsent.value = marks
    try {
      if (marks.length) localStorage.setItem(key, JSON.stringify(marks))
      else localStorage.removeItem(key)
      return true
    } catch {
      return false
    }
  }

  return {
    unsent,
    add: (mark) => keep([...unsent.value, mark]),
    drop: (id) => keep(unsent.value.filter((one) => one.id !== id)),
  }
}
