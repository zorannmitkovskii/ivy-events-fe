<template>
  <BaseModal :open="open" :title="modalTitle" @close="emit('close')">
    <form class="form" @submit.prevent="submit">
      <div v-if="conflict" ref="conflictBox" class="conflict" role="alert" tabindex="-1" data-testid="task-conflict">
        <b>{{ t("tables.tasks.conflict.title") }}</b>
        <p>{{ t("tables.tasks.conflict.saved") }}</p>
        <ul>
          <li v-for="line in savedLines" :key="line">{{ line }}</li>
        </ul>
        <div class="conflict-actions">
          <button type="button" data-testid="conflict-take" @click="emit('take-saved')">{{ t("tables.tasks.conflict.take") }}</button>
          <button type="button" data-testid="conflict-overwrite" @click="submit('overwrite')">{{ t("tables.tasks.conflict.overwrite") }}</button>
        </div>
      </div>
      <div class="field">
        <label>{{ t("tables.tasks.form.title") }} *</label>
        <input
          class="input"
          v-model="title"
          :placeholder="t('tables.tasks.form.titlePh')"
        />
        <div v-if="errors.title" class="err">{{ errors.title }}</div>
      </div>

      <div class="field">
        <label>{{ t("tables.tasks.form.description") }}</label>
        <textarea
          class="input textarea"
          v-model="description"
          :placeholder="t('tables.tasks.form.descriptionPh')"
          rows="3"
        />
      </div>

      <label class="counted">
        <input v-model="counted" type="checkbox" data-testid="due-counted" />
        <span>{{ t("tables.tasks.deadline.counted") }}<small>{{ t(counted ? "tables.tasks.deadline.moves" : "tables.tasks.deadline.stays") }}</small></span>
      </label>

      <div class="two">
        <div v-if="!counted" class="field">
          <label>{{ t("tables.tasks.form.dueDate") }}</label>
          <DateInput input-class="input" v-model="dueDate" />
        </div>
        <div v-else class="field">
          <label :for="daysId">{{ t("tables.tasks.deadline.days") }}</label>
          <div class="days">
            <input :id="daysId" v-model.number="days" class="input" type="number" min="0" max="1100" inputmode="numeric" data-testid="due-days" />
            <select v-model.number="side" class="select" :aria-label="t('tables.tasks.deadline.side')" data-testid="due-side">
              <option :value="-1">{{ t("tables.tasks.deadline.before") }}</option>
              <option :value="1">{{ t("tables.tasks.deadline.after") }}</option>
            </select>
          </div>
        </div>

        <div v-if="isReminder" class="field">
          <label>{{ t("tables.tasks.form.time") }}</label>
          <input class="input" type="time" v-model="dueTime" />
        </div>

        <div v-if="!isReminder" class="field">
          <label>{{ t("tables.tasks.form.status") }} *</label>
          <select class="select" v-model="status">
            <option value="PENDING">{{ t("tables.tasks.pending") }}</option>
            <option value="IN_PROGRESS">{{ t("tables.tasks.inProgress") }}</option>
            <option value="DONE">{{ t("tables.tasks.completed") }}</option>
          </select>
        </div>
      </div>

      <div class="field">
        <label :for="remindId">{{ t("tables.tasks.form.remind") }}</label>
        <select :id="remindId" class="select" v-model="remindDaysBefore" :disabled="!dueDate && !counted" data-testid="task-remind">
          <option v-for="days in REMIND_CHOICES" :key="days" :value="days">
            {{ t(`tables.tasks.form.remindOptions.${days}`) }}
          </option>
        </select>
        <p v-if="!dueDate && !counted" class="hint">{{ t("tables.tasks.form.remindNeedsDate") }}</p>
      </div>

      <div v-if="!isReminder" class="field">
        <label>{{ t("tables.tasks.form.priority") }}</label>
        <select class="select" v-model="priority">
          <option value="LOW">{{ t("tables.tasks.priorityLow") }}</option>
          <option value="MEDIUM">{{ t("tables.tasks.priorityMedium") }}</option>
          <option value="HIGH">{{ t("tables.tasks.priorityHigh") }}</option>
        </select>
      </div>

      <div v-if="assignees.length" class="field">
        <label :for="assigneeId">{{ t("tables.tasks.board.assignee") }}</label>
        <select :id="assigneeId" class="select" v-model="assignee" data-testid="task-assignee">
          <option value="">{{ t("tables.tasks.board.unassigned") }}</option>
          <option v-for="person in assignees" :key="person.id" :value="person.id">{{ person.name || "—" }}</option>
        </select>
      </div>

      <TaskAfter v-if="!isReminder && others.length" v-model="after" :tasks="others" />
      <TaskChecklist v-if="!isReminder" ref="stepsRef" v-model="checklist" />
    </form>
    <!-- A vendor cancelled: the other quotes and vendors are there (AG-89). -->
    <p v-if="notesOf && task?.replacesId" class="hint"><router-link :to="{ path: `/${locale}/dashboard/events/quotes`, query: { eventId: notesOf } }" data-testid="task-replace">{{ t("tables.tasks.replaceVendor") }}</router-link></p>
    <!-- Outside the form: a note is saved on its own, not with the task. -->
    <TaskNotes v-if="open && isEdit && notesOf" :event-id="notesOf" :task-id="String(task.id)" />

    <template #footer>
      <ButtonMain v-if="isEdit && removable" class="delete" variant="danger" type="button" data-testid="task-delete" @click="emit('remove', task)">
        {{ t("common.delete") }}
      </ButtonMain>
      <ButtonMain variant="outline" type="button" @click="emit('close')">
        {{ t("common.cancel") }}
      </ButtonMain>
      <ButtonMain v-if="!conflict" variant="main" type="button" :disabled="saving" data-testid="task-save" @click="submit()">
        {{ t("common.save") }}
      </ButtonMain>
    </template>
  </BaseModal>
</template>

<script setup>
import { ref, watch, computed, nextTick, useId } from "vue";
import { useI18n } from "vue-i18n";
import BaseModal from "@/components/ui/BaseModal.vue";
import ButtonMain from "@/components/generic/ButtonMain.vue";
import DateInput from "@/components/generic/DateInput.vue";
import TaskChecklist from "@/components/dashboard/tables/TaskChecklist.vue";
import TaskNotes from "@/components/agency/TaskNotes.vue";
import TaskAfter from "@/components/dashboard/tables/TaskAfter.vue";
import { dayText } from "@/composables/useAdminNames";

const { t, locale } = useI18n();

const props = defineProps({
  open: { type: Boolean, default: false },
  type: { type: String, default: "TASK" },
  task: { type: Object, default: null },
  /** `{ id, name }` people it may be given to; none hides the choice. */
  assignees: { type: Array, default: () => [] },
  /** Every task of its event, to say what it waits for. */
  siblings: { type: Array, default: () => [] },
  /** What is saved now, when somebody else saved after this form was opened. */
  conflict: { type: Object, default: null },
  saving: { type: Boolean, default: false },
  /** The event whose team notes are shown; only for the staff of its agency (AG-66). */
  notesOf: { type: String, default: "" },
  removable: { type: Boolean, default: true }
});

const emit = defineEmits(["close", "submit", "remove", "take-saved", "overwrite"]);

const isEdit = computed(() => !!props.task);
const isReminder = computed(() => props.type === "REMINDER");

const title = ref("");
const description = ref("");
const dueDate = ref("");
const dueTime = ref("");
const status = ref("PENDING");
const priority = ref("MEDIUM");
/** Days before the deadline the bell rings; 0 is not at all. The server knows the same four. */
const REMIND_CHOICES = [0, 1, 3, 7];
const DEFAULT_REMIND = 1;
const remindId = useId();
const remindDaysBefore = ref(DEFAULT_REMIND);
const assigneeId = useId();
const assignee = ref("");
const checklist = ref([]);
const stepsRef = ref(null);
const conflictBox = ref(null);
const errors = ref({ title: "" });
/** Due so many days before or after the event's day, which moves with it, instead of on a chosen date (AG-63). */
const counted = ref(false);
const days = ref(0);
const side = ref(-1);
const daysId = useId();
const after = ref([]);
const others = computed(() => props.siblings.filter((one) => one.id !== props.task?.id));

const modalTitle = computed(() => {
  if (isEdit.value) return t("tables.tasks.editTask");
  return props.type === "REMINDER"
    ? t("tables.tasks.addReminder")
    : t("tables.tasks.addTask");
});

const STATUS_TEXT = { PENDING: "pending", IN_PROGRESS: "inProgress", DONE: "completed" };
const PRIORITY_TEXT = { LOW: "priorityLow", MEDIUM: "priorityMedium", HIGH: "priorityHigh" };

/** What stands on the server, in the words of the form. */
const savedLines = computed(() => {
  const now = props.conflict;
  if (!now) return [];
  const line = (key, value) => `${t(key)}: ${value}`;
  const who = props.assignees.find((person) => person.id === now.assigneeUserId)?.name;
  const steps = now.checklist ?? [];
  return [
    line("tables.tasks.form.title", now.title),
    now.description && line("tables.tasks.form.description", now.description),
    line("tables.tasks.form.dueDate", now.dueDate && !now.catchUp ? dayText(now.dueDate.substring(0, 10), locale.value) : "—"),
    line("tables.tasks.form.status", t(`tables.tasks.${STATUS_TEXT[now.status] ?? "pending"}`)),
    line("tables.tasks.form.priority", t(`tables.tasks.${PRIORITY_TEXT[now.priority] ?? "priorityMedium"}`)),
    who && line("tables.tasks.board.assignee", who),
    steps.length && line("tables.tasks.steps.title", t("tables.tasks.steps.progress", { done: steps.filter((step) => step.done).length, n: steps.length })),
  ].filter(Boolean);
});

watch(() => props.conflict, async (now) => {
  if (!now) return;
  await nextTick();
  conflictBox.value?.focus();
  conflictBox.value?.scrollIntoView?.({ block: "nearest" });
});

watch(
  [() => props.open, () => props.task],
  ([v]) => {
    if (v) {
      const fromEvent = props.task?.daysFromEvent ?? null;
      // One to catch up on has no day of its own yet; opening it must not make it late.
      counted.value = fromEvent !== null && !props.task.catchUp;
      days.value = Math.abs(fromEvent ?? 0);
      side.value = fromEvent > 0 ? 1 : -1;
      after.value = [...(props.task?.afterTasks ?? [])];
      assignee.value = props.task?.assigneeUserId || "";
      checklist.value = (props.task?.checklist ?? []).map((step) => ({ ...step }));
      stepsRef.value?.clear();
      remindDaysBefore.value = props.task?.remindDaysBefore ?? DEFAULT_REMIND;
      if (props.task) {
        title.value = props.task.title || "";
        description.value = props.task.description || "";
        dueDate.value = props.task.dueDate ? props.task.dueDate.substring(0, 10) : "";
        dueTime.value = props.task.dueTime || "";
        status.value = props.task.status || "PENDING";
        priority.value = props.task.priority || "MEDIUM";
      } else {
        title.value = "";
        description.value = "";
        dueDate.value = "";
        dueTime.value = "";
        status.value = "PENDING";
        priority.value = "MEDIUM";
      }
      errors.value = { title: "" };
    }
  }
);

function submit(as = "submit") {
  errors.value.title = title.value.trim() ? "" : t("tables.tasks.form.titleRequired");
  if (errors.value.title) return;

  const payload = {
    title: title.value.trim(),
    // Empty rather than null on a change: null would leave the old text standing.
    description: description.value.trim() || (isEdit.value ? "" : null),
    dueDate: dueDate.value || null,
    dueTime: dueTime.value || null,
    status: status.value,
    priority: priority.value,
    remindDaysBefore: remindDaysBefore.value,
    type: props.task?.type || props.type
  };
  if (!isReminder.value) {
    const typed = stepsRef.value?.pending();
    payload.checklist = [...checklist.value, ...(typed ? [{ text: typed, done: false }] : [])]
      .map((step) => ({ text: step.text.trim(), done: step.done }))
      .filter((step) => step.text);
  }
  if (!isReminder.value) payload.afterTasks = after.value;
  if (counted.value) payload.daysFromEvent = side.value * Math.min(1100, Math.max(0, Math.round(Number(days.value)) || 0));
  else if (isEdit.value && !props.task.catchUp && (props.task.daysFromEvent ?? null) !== null) payload.fixedDate = true;
  if (props.assignees.length) payload.assigneeUserId = assignee.value || null;

  if (isEdit.value) payload.id = props.task.id;

  emit(as === "overwrite" ? "overwrite" : "submit", payload);
}
</script>

<style scoped>
.form { display: grid; gap: 16px; }

.field label {
  font-size: 13px;
  font-weight: 600;
  color: var(--brand-main);
  display: block;
  margin-bottom: 6px;
}

.input, .select, .field :deep(input.input) {
  width: 100%;
  border: 2px solid var(--neutral-300);
  background: var(--bg-main);
  border-radius: 10px;
  padding: 10px 12px;
  font-size: 14px;
  color: var(--brand-main);
  outline: none;
  transition: border-color 0.2s ease;
}
.input:focus, .select:focus {
  border-color: var(--brand-gold);
}

.select:disabled { opacity: 0.6; cursor: not-allowed; }
.hint { margin: 6px 0 0; font-size: 12px; color: var(--neutral-500); }

.delete { margin-right: auto; }
.days { display: grid; grid-template-columns: 90px 1fr; gap: 8px; }
.counted { display: flex; align-items: flex-start; gap: 10px; color: var(--brand-main); font-size: 14px; font-weight: 600; }
.counted input { flex: none; width: 20px; height: 20px; margin: 0; }
.counted small { display: block; margin-top: 2px; color: var(--neutral-500); font-size: 12px; font-weight: 400; }

.conflict {
  padding: 12px 14px;
  border: 1px solid var(--gold);
  border-radius: 10px;
  background: var(--mist-2);
  color: var(--ink);
  font-size: 13.5px;
}
.conflict p { margin: 4px 0; }
.conflict ul { margin: 0 0 10px; padding-left: 18px; }
.conflict li { overflow-wrap: anywhere; }
.conflict-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.conflict-actions button {
  min-height: 40px;
  padding: 0 14px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--card);
  color: var(--ink);
  font: inherit;
  font-weight: 600;
}

.textarea {
  resize: vertical;
  font-family: inherit;
}

.two {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

@media (max-width: 600px) {
  .two { grid-template-columns: 1fr; }
}

.err {
  margin-top: 6px;
  font-size: 12px;
  color: var(--error);
  font-weight: 600;
}
</style>
