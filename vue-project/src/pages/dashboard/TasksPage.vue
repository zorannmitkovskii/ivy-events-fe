<template>
  <div class="dash-page">
    <PageHeader :title="t('tables.tasks.title')" />
    <PlanningNotice management />

    <DashboardToolbar>
      <template #actions>
        <div v-if="assignees.length" class="view-toggle" role="group" :aria-label="t('agencyTasks.scopeLabel')">
          <button type="button" :class="{ on: scope === 'all' }" :aria-pressed="scope === 'all'" data-testid="tasks-all" @click="scope = 'all'">{{ t('agencyTasks.scopeAll') }}</button>
          <button type="button" :class="{ on: scope === 'mine' }" :aria-pressed="scope === 'mine'" data-testid="tasks-mine" @click="scope = 'mine'">{{ t('agencyTasks.scopeMine') }}</button>
        </div>
        <div class="view-toggle" role="group" :aria-label="t('tables.tasks.board.view')">
          <button
            type="button"
            :class="{ on: view === 'table' }"
            :aria-pressed="view === 'table'"
            @click="setView('table')"
          >{{ t('tables.tasks.board.asTable') }}</button>
          <button
            type="button"
            :class="{ on: view === 'board' }"
            :aria-pressed="view === 'board'"
            @click="setView('board')"
          >{{ t('tables.tasks.board.asBoard') }}</button>
        </div>
        <ButtonMain variant="main" @click="openTaskModal">
          {{ t('tables.tasks.addTask') }}
        </ButtonMain>
        <ButtonMain variant="outline" @click="openReminderModal">
          {{ t('tables.tasks.setReminder') }}
        </ButtonMain>
        <ButtonMain v-if="agency && tasks.length" variant="outline" data-testid="keep-template" @click="keeping = true">
          {{ t('keepTemplate.open') }}
        </ButtonMain>
      </template>
    </DashboardToolbar>

    <TaskPlanCard v-if="onboardingStore.eventId" :event-id="String(onboardingStore.eventId)" @chosen="load" />
    <CatchUpPanel :tasks="catchUpTasks" :clear-tasks="clearCatchUp" @edit="openEditModal" />

    <TasksPanel
      v-if="view === 'table'"
      :key="listKey"
      :tasks="listedTasks"
      :all="tasks"
      :assignees="assignees"
      @toggle-task="handleToggle"
      @change-status="handleChangeStatus"
      @change-priority="handleChangePriority"
      @edit="openEditModal"
    />

    <template v-else>
      <p class="board-hint">{{ t('tables.tasks.board.hint') }}</p>
      <TaskBoard
        :tasks="listedTasks"
        :all="tasks"
        :assignees="assignees"
        @reorder="handleReorder"
        @move="handleMove"
        @assign="handleAssign"
        @edit="openEditModal"
      />
    </template>

    <KeepTemplateDialog v-if="agency && onboardingStore.eventId" :open="keeping" :event-id="String(onboardingStore.eventId)" @close="keeping = false" />
    <AddTaskModal
      :open="modalOpen"
      :type="modalType"
      :task="editingTask"
      :assignees="assignees"
      :conflict="conflict"
      :siblings="tasks"
      :notes-of="teamEventId"
      :saving="saving"
      @close="closeModal"
      @submit="handleSubmitTask"
      @remove="handleRemoveTask"
      @take-saved="edit.takeSaved"
      @overwrite="(payload) => handleSubmitTask(payload, true)"
    />
  </div>
</template>

<script setup>
import PageHeader from '@/components/ui/PageHeader.vue'
import PlanningNotice from '@/components/dashboard/packages/PlanningNotice.vue'
import { computed, ref, watch, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import DashboardToolbar from '@/components/dashboard/DashboardToolbar.vue';
import ButtonMain from '@/components/generic/ButtonMain.vue';
import TaskPlanCard from '@/components/agency/TaskPlanCard.vue';
import KeepTemplateDialog from '@/components/agency/KeepTemplateDialog.vue';
import CatchUpPanel from '@/components/dashboard/tables/CatchUpPanel.vue';
import TasksPanel from '@/components/dashboard/tables/TasksPanel.vue';
import TaskBoard from '@/components/dashboard/tables/TaskBoard.vue';
import { taskBoardService } from '@/services/taskBoard.service';
import AddTaskModal from '@/components/dashboard/tables/AddTaskModal.vue';
import { useTasks } from '@/composables/useTasks';
import { isTaskConflict, useTaskEdit } from '@/composables/useTaskEdit';
import { getUserId, hasRole } from '@/services/auth.service';
import { wholeColumn } from '@/utils/taskState';
import { onboardingStore } from '@/store/onboarding.store';
import { confirmDialog } from '@/composables/useConfirm';
import { getErrorMessage } from '@/services/apiError';
import { useToast } from "@/composables/useToast";

/*
  Remembered per browser rather than per account. Which view somebody
  prefers is a property of the screen they are sitting at, and storing it on
  the server would mean a round trip before the first paint to answer a
  question the browser already knows.
*/
const VIEW_KEY = 'ivy.tasks.view';

function savedView() {
  try {
    return localStorage.getItem(VIEW_KEY) === 'board' ? 'board' : 'table';
  } catch {
    // Private browsing, or storage blocked. The table is the safe default.
    return 'table';
  }
}

const view = ref(savedView());

function setView(next) {
  view.value = next;
  try {
    localStorage.setItem(VIEW_KEY, next);
  } catch {
    // Not worth telling anybody about; the choice just will not survive.
  }
}

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const { tasks, load, createTask, toggleTask, updateStatus, updatePriority, removeTask } = useTasks();
const toast = useToast();

// Started or finished, a task is ordinary work; only what waits is to catch up on.
const isCatchUp = (task) => Boolean(task.catchUp) && task.status === 'PENDING';
const scope = ref('all');
const myId = getUserId();
const visibleTasks = computed(() => scope.value === 'mine' ? tasks.value.filter((task) => task.assigneeUserId === myId) : tasks.value);
const catchUpTasks = computed(() => visibleTasks.value.filter(isCatchUp));
const listedTasks = computed(() => visibleTasks.value.filter((task) => !isCatchUp(task)));

/** Bumped when the server refuses: a ticked box and a changed select go back to what is saved. */
const listKey = ref(0);

async function refused(error) {
  toast.error(isTaskConflict(error) ? t('tables.tasks.conflict.moved') : getErrorMessage(error));
  await load();
  listKey.value++;
}

/** The dropped order with the cards the screen does not show left where they were. */
const columnAfter = (status, taskIds, movedId) =>
  wholeColumn(tasks.value.filter((task) => task.status === status && task.id !== movedId), taskIds);

async function clearCatchUp(taskIds, done) {
  await taskBoardService.clearCatchUp(onboardingStore.eventId, taskIds, done);
  await load();
}

const assignees = ref([]);
const agency = hasRole('AGENCY') || hasRole('AGENCY_MEMBER');
/** Set only for staff of the agency behind this event: they are among the people a task may be given to. */
const teamEventId = computed(() => (agency && assignees.value.some((person) => person.id === getUserId()) ? String(onboardingStore.eventId) : ""));
const keeping = ref(false);

/*
  Who a task can be given to, for the list, the board and the form. An event with no agency behind
  it has nobody to assign to, and the endpoint answers with an empty list
  rather than an error — so the picker simply stays disabled.
*/
async function loadAssignees() {
  const eventId = onboardingStore.eventId;
  if (!eventId || assignees.value.length) return;
  try {
    const response = await taskBoardService.assignable(eventId);
    assignees.value = response?.data?.data ?? response?.data ?? [];
  } catch {
    // The board still works; only the picker is missing its names.
  }
}

async function handleReorder(status, taskIds) {
  const eventId = onboardingStore.eventId;
  if (!eventId) return;
  try {
    await taskBoardService.reorder(eventId, status, columnAfter(status, taskIds));
  } catch (e) {
    await refused(e);
    return;
  }
  // Reload rather than patch in place: the server decides the numbering,
  // and two copies of an order is how the two stop matching.
  await load();
}

async function handleMove(taskId, status, taskIds) {
  const eventId = onboardingStore.eventId;
  if (!eventId) return;
  const before = tasks.value;
  const from = before.find((task) => task.id === taskId)?.status;
  const order = columnAfter(status, taskIds, taskId);
  // On screen at once, and back in its column if the server refuses.
  tasks.value = before.map((task) => (task.id === taskId ? { ...task, status, sortOrder: order.indexOf(taskId) } : task));
  try {
    await taskBoardService.move(eventId, taskId, status, order, from);
  } catch (e) {
    tasks.value = before;
    await refused(e);
    return;
  }
  await load();
}

async function handleAssign(taskId, assigneeUserId) {
  const eventId = onboardingStore.eventId;
  if (!eventId) return;
  try {
    await taskBoardService.assign(eventId, taskId, assigneeUserId);
  } catch (e) {
    await refused(e);
    return;
  }
  await load();
}

const modalOpen = ref(false);
const modalType = ref('TASK');
const edit = useTaskEdit();
const { task: editingTask, conflict, saving } = edit;

onMounted(async () => {
  await Promise.all([load(), loadAssignees()]);
});

// Auto-open modal when navigated with ?action=add
watch(() => route.query.action, (action) => {
  if (action === "add") {
    openTaskModal();
    router.replace({ ...route, query: {} });
  }
}, { immediate: true });

function openTaskModal() {
  edit.open(null);
  modalType.value = 'TASK';
  modalOpen.value = true;
}

function openReminderModal() {
  edit.open(null);
  modalType.value = 'REMINDER';
  modalOpen.value = true;
}

function openEditModal(task) {
  edit.open({ ...task, eventId: onboardingStore.eventId });
  modalType.value = task.type || 'TASK';
  modalOpen.value = true;
}

function closeModal() {
  modalOpen.value = false;
  edit.open(null);
}

async function handleSubmitTask(payload, over = false) {
  try {
    if (payload.id) {
      // Somebody was first: the form stays open and says what is saved now.
      if (!(await (over ? edit.overwrite(payload) : edit.save(payload)))) return;
    } else {
      const { assigneeUserId, ...fields } = payload;
      const created = await createTask(fields);
      if (assigneeUserId) await taskBoardService.assign(onboardingStore.eventId, created.id, assigneeUserId);
    }
    closeModal();
    await load();
  } catch (e) {
    // The form stays open with what was typed.
    toast.error(getErrorMessage(e));
  }
}

async function handleRemoveTask(task) {
  if (!(await confirmDialog(t('tables.tasks.confirmDelete', { name: task.title }), { danger: true }))) return;
  try {
    await removeTask(task.id);
    closeModal();
  } catch (e) {
    toast.error(getErrorMessage(e));
  }
}

async function handleToggle(taskId) {
  try {
    await toggleTask(taskId);
  } catch (e) {
    await refused(e);
  }
}

async function handleChangeStatus(taskId, status) {
  try {
    await updateStatus(taskId, status);
  } catch (e) {
    await refused(e);
  }
}

async function handleChangePriority(taskId, priority) {
  try {
    await updatePriority(taskId, priority);
  } catch (e) {
    await refused(e);
  }
}
</script>

<style scoped>
.view-toggle {
  display: flex;
  border: 1px solid var(--line);
  border-radius: 9px;
  overflow: hidden;
}

.view-toggle button {
  padding: 7px 12px;
  border: 0;
  background: var(--card);
  color: var(--ink-2);
  font-size: 13px;
}

.view-toggle button.on {
  background: var(--ivy);
  color: var(--on-ivy, #fff);
}
</style>
