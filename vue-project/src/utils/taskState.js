/** Finished or called off: nothing waits for it any more. */
export const isClosed = (task) => task?.status === 'DONE' || task?.status === 'CANCELED'

/** What has to be finished before this one and is not; a task that was deleted is waited for no more (AG-63). */
export function waitsFor(task, all) {
  const after = task?.afterTasks ?? []
  return isClosed(task) || !after.length ? [] : all.filter((other) => after.includes(other.id) && !isClosed(other))
}

/** Its time has passed and it is still to be done: a closed task is never late, nor one to catch up on. */
export function isLate(task, now = new Date()) {
  const due = task?.dueDate ?? task?.dueAt
  if (!due || task.catchUp || task.status === 'DONE' || task.status === 'CANCELED') return false
  return new Date(due) < now
}

/**
 * The whole column after a drop among the cards that were on screen.
 *
 * <p>Cards a filter hides keep their places; the visible ones take the
 * remaining places in the order they were dropped in.
 *
 * @param column every task of the column, any order
 * @param visibleIds the visible ones as dropped, the moved card included
 */
export function wholeColumn(column, visibleIds) {
  const queue = [...visibleIds]
  const visible = new Set(visibleIds)
  const placed = column
    .slice()
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || String(a.id).localeCompare(String(b.id)))
    .map((task) => (visible.has(task.id) ? queue.shift() : task.id))
  return [...placed, ...queue]
}
