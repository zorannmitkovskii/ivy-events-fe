import { ref } from 'vue'
import { unwrapData } from '@/services/workspaceInbox.service'

/** The reminders the bell offers "done" and "tomorrow" on. Late ones go to the tasks page. */
export const ACTIONABLE_TASK_REMINDERS = ['TASK_BEFORE', 'TASK_TODAY']

/**
 * Where each task a bell reminder is about stands now, so a reminder for a
 * task that was since ticked off or deleted offers nothing to press.
 *
 * <p>One list call for the whole panel. Until it answers, or when it fails,
 * nothing is known and the buttons show: the server has the last word, and a
 * refusal is shown as a message.
 */
export function useTaskStatuses() {
  /** Task id → status; null while unknown. */
  const statuses = ref(null)

  async function load(fetchTasks) {
    try {
      const list = unwrapData(await fetchTasks())
      statuses.value = new Map((Array.isArray(list) ? list : []).map((task) => [String(task.id), task.status]))
    } catch {
      statuses.value = null
    }
  }

  /** @returns the task's status, 'GONE' when the list does not have it, null when nothing is known */
  function statusOf(taskId) {
    if (!statuses.value || !taskId) return null
    return statuses.value.get(String(taskId)) ?? 'GONE'
  }

  function setStatus(taskId, status) {
    if (statuses.value && taskId) statuses.value.set(String(taskId), status)
  }

  return { statuses, load, statusOf, setStatus }
}
