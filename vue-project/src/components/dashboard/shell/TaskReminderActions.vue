<template>
  <div v-if="taskId && (canAct || note)" class="task-actions" @click.stop>
    <p v-if="note" class="task-actions-note" role="status" data-testid="task-action-note">
      {{ t(`notifications.taskActions.${note}`) }}
    </p>
    <div v-if="canAct" class="task-actions-row">
      <button type="button" class="task-actions-done" data-testid="task-done" :disabled="busy" @click="onDone">
        {{ t('notifications.taskActions.done') }}
      </button>
      <button
        type="button"
        data-testid="task-snooze"
        :disabled="busy"
        :title="t('notifications.taskActions.snoozeHint')"
        @click="onSnooze"
      >
        {{ t('notifications.taskActions.snooze') }}
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { tasksService } from '@/services/tasks.service'

/**
 * "Done" and "remind me tomorrow" under a task reminder in the bell.
 *
 * <p>Done is the tasks page's own status change, so the same people may do
 * it; tomorrow asks the server to ring once more the next morning. A refusal
 * (no rights, gone, already done) is a line in the panel, never an error page.
 */

const OPEN = ['PENDING', 'IN_PROGRESS']

const props = defineProps({
  taskId: { type: String, default: null },
  /** From the panel's one list call: a status, 'GONE', or null when not known. */
  status: { type: String, default: null },
})

/** 'DONE' with the task's new status, or 'SNOOZED'; the bell marks the notice read. */
const emit = defineEmits(['acted'])

const { t } = useI18n()

const busy = ref(false)
const note = ref('')
/** Answered for good: nothing more to press on this notice. */
const settled = ref(false)

const canAct = computed(() => !settled.value && (props.status == null || OPEN.includes(props.status)))

async function onDone() {
  await act(() => tasksService.updateStatus(props.taskId, { status: 'DONE' }), 'doneOk', 'DONE')
}

async function onSnooze() {
  await act(() => tasksService.snooze(props.taskId), 'snoozedOk', 'SNOOZED')
}

async function act(call, ok, outcome) {
  if (busy.value) return
  busy.value = true
  try {
    await call()
    note.value = ok
    settled.value = true
    emit('acted', outcome)
  } catch (error) {
    const refusal = { 403: 'noRights', 404: 'gone', 409: 'alreadyDone' }[error?.status]
    note.value = refusal || 'failed'
    settled.value = Boolean(refusal)
    if (refusal === 'alreadyDone') emit('acted', 'DONE')
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.task-actions {
  margin-top: 6px;
}

.task-actions-row {
  display: flex;
  gap: 8px;
}

.task-actions-row button {
  padding: 4px 12px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--card);
  color: var(--ink-2);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}

.task-actions-row button:hover:not(:disabled) {
  border-color: var(--ivy);
  color: var(--ivy);
}

.task-actions-row button:disabled {
  opacity: 0.6;
  cursor: default;
}

.task-actions-row .task-actions-done {
  border-color: var(--ivy);
  color: var(--ivy);
}

.task-actions-note {
  margin: 0 0 6px;
  font-size: 13px;
  color: var(--ink-2);
}
</style>
