import i18n from '@/i18n';
import { ref, computed } from "vue";
import { tasksService } from "@/services/tasks.service";
import { onboardingStore } from "@/store/onboarding.store";
import { checkDraftLimit } from "@/utils/draftLimits";
import { getErrorMessage } from "@/services/apiError";

export function useTasks() {
  const eventId = computed(() => onboardingStore.eventId);

  const tasks = ref([]);
  const loading = ref(false);
  const error = ref(null);

  async function load() {
    // No event chosen yet: no tasks, and no request for "the tasks of no event".
    if (!eventId.value) {
      tasks.value = [];
      return;
    }

    loading.value = true;
    error.value = null;
    try {
      const list = await tasksService.list(eventId.value);
      tasks.value = Array.isArray(list) ? list.map(fromApi) : [];
    } catch (e) {
      error.value = getErrorMessage(e);
    } finally {
      loading.value = false;
    }
  }

  async function createTask(payload) {
    const limitHit = checkDraftLimit("tasks", tasks.value.length);
    if (limitHit) {
      throw new Error(i18n.global.t("errors.draftLimit.tasks", { n: limitHit.limit }));
    }
    const created = fromApi(await tasksService.create(toApi({ ...payload, eventId: eventId.value })));
    tasks.value.push(created);
    return created;
  }

  async function toggleTask(taskId) {
    const task = tasks.value.find((t) => t.id === taskId);
    if (!task) return;
    const newStatus = task.status === "DONE" ? "PENDING" : "DONE";
    await tasksService.updateStatus(taskId, { status: newStatus });
    task.status = newStatus;
  }

  async function updateStatus(taskId, status) {
    await tasksService.updateStatus(taskId, { status });
    const task = tasks.value.find((t) => t.id === taskId);
    if (task) task.status = status;
  }

  async function updatePriority(taskId, priority) {
    await tasksService.updatePriority(taskId, { priority });
    const task = tasks.value.find((t) => t.id === taskId);
    if (task) task.priority = priority;
  }

  async function updateTask(taskId, payload) {
    const updated = fromApi(await tasksService.update(taskId, toApi(payload)));
    const idx = tasks.value.findIndex((t) => t.id === taskId);
    if (idx !== -1) tasks.value[idx] = updated;
    return updated;
  }

  async function removeTask(taskId) {
    await tasksService.remove(taskId);
    tasks.value = tasks.value.filter((t) => t.id !== taskId);
  }

  return {
    tasks,
    loading,
    error,
    load,
    createTask,
    updateTask,
    toggleTask,
    updateStatus,
    updatePriority,
    removeTask
  };
}

/**
 * The API names a task's deadline `date` (a LocalDateTime); the board, the
 * row and the edit modal read and write `dueDate` (yyyy-mm-dd) + `dueTime`
 * (HH:mm). Without this mapping the "Due" column always showed "—" and a date
 * typed into the modal was dropped by the server.
 */
export function fromApi(task) {
  if (!task || typeof task !== "object") return task;
  const raw = task.dueDate ?? task.date ?? null;
  const time = typeof raw === "string" && raw.length >= 16 ? raw.substring(11, 16) : "";
  return { ...task, dueDate: raw, dueTime: task.dueTime ?? (time && time !== "12:00" ? time : "") };
}

export function toApi(payload) {
  if (!payload || typeof payload !== "object") return payload;
  const { dueDate, dueTime, ...rest } = payload;
  if (rest.date !== undefined) return rest;
  const day = typeof dueDate === "string" ? dueDate.substring(0, 10) : "";
  return { ...rest, date: day ? `${day}T${dueTime || "12:00"}:00` : null };
}
