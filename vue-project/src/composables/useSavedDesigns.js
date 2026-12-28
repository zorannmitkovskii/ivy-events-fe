import { ref } from 'vue'

/** The designs a visitor put a heart on, kept on this device only. */
const KEY = 'ivy.savedDesigns'

function read() {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY))
    return Array.isArray(kept) ? kept.filter((id) => typeof id === 'string') : []
  } catch {
    return []
  }
}

export function useSavedDesigns() {
  const saved = ref(read())
  const isSaved = (id) => saved.value.includes(id)
  function toggleSaved(id) {
    // Read again: another tab may have saved something since.
    const now = read()
    saved.value = isSaved(id) ? now.filter((x) => x !== id) : [...new Set([...now, id])]
    try {
      localStorage.setItem(KEY, JSON.stringify(saved.value))
    } catch { /* private window: remembered until the page is left */ }
  }
  return { saved, isSaved, toggleSaved }
}
