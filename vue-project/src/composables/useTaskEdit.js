import { ref } from 'vue'
import { tasksService } from '@/services/tasks.service'
import { taskBoardService } from '@/services/taskBoard.service'
import { fromApi, toApi } from '@/composables/useTasks'
import { extractApiError } from '@/services/apiError'

const CHANGED = 'CONFLICT_TASK_CHANGED'

/** Somebody else changed or moved the task since this screen read it (AG-62). */
export function isTaskConflict(error) {
  const code = error?.errorCode ?? extractApiError(error)?.errorCode
  return code === CHANGED
}

/**
 * One task open for editing (AG-62).
 *
 * <p>A save says which copy it was made from. When the server holds a newer
 * one nothing is written: the form stays as typed, `conflict` carries what is
 * saved now, and the person picks whose version stands.
 */
export function useTaskEdit() {
  const task = ref(null)
  const conflict = ref(null)
  const saving = ref(false)
  let revision = null

  function open(next) {
    task.value = next ? { ...next } : null
    revision = next?.revision ?? null
    conflict.value = null
  }

  /** @returns the saved task, or null when somebody was first */
  async function save(payload) {
    const { id, assigneeUserId, ...fields } = payload
    saving.value = true
    try {
      const body = { ...toApi(fields), noDate: !fields.dueDate && fields.daysFromEvent === undefined }
      if (revision !== null) body.revision = revision
      let saved = fromApi(await tasksService.update(id, body))
      revision = saved?.revision ?? revision
      if (assigneeUserId !== undefined && (assigneeUserId || null) !== (saved?.assigneeUserId ?? null)) {
        await taskBoardService.assign(task.value.eventId, id, assigneeUserId || null)
        saved = { ...saved, assigneeUserId: assigneeUserId || null }
      }
      conflict.value = null
      return saved
    } catch (error) {
      if (!isTaskConflict(error)) throw error
      conflict.value = fromApi(await tasksService.getById(id))
      return null
    } finally {
      saving.value = false
    }
  }

  /** Throws away what was typed and shows what is saved. */
  function takeSaved() {
    open(conflict.value)
  }

  /** The person has seen the other version and saves over it. */
  function overwrite(payload) {
    revision = conflict.value?.revision ?? revision
    return save(payload)
  }

  return { task, conflict, saving, open, save, takeSaved, overwrite }
}
