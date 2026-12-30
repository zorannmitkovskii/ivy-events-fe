/**
 * What somebody last opened from the search (AG-45), per account on this device.
 *
 * <p>Only kinds and ids. The names are asked for each time, so a client that
 * somebody may no longer see, or that is gone, leaves the list by itself.
 */
const MAX = 6

const keyOf = (userId) => `ivy.search.recent.${userId}`

export function recentRecords(userId) {
  if (!userId) return []
  try {
    const refs = JSON.parse(localStorage.getItem(keyOf(userId)) || '[]')
    return Array.isArray(refs) ? refs.filter((ref) => typeof ref === 'string') : []
  } catch {
    return []
  }
}

export function rememberRecord(userId, hit) {
  if (!userId || !hit?.id) return
  const ref = `${hit.kind}:${hit.id}`
  try {
    localStorage.setItem(keyOf(userId), JSON.stringify([ref, ...recentRecords(userId).filter((old) => old !== ref)].slice(0, MAX)))
  } catch {
    /* storage is off: the search works without its memory */
  }
}
