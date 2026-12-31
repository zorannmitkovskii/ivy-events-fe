<template>
  <section v-if="plan?.asked" class="s-card s-card-pad task-plan" data-testid="task-plan">
    <h2>{{ t("taskPlan.title") }}</h2>
    <p>{{ t("taskPlan.intro") }}</p>

    <label class="task-plan__pick">
      <span>{{ t("taskPlan.template") }}</span>
      <select v-model="key" data-testid="plan-pick">
        <optgroup v-if="own.length" :label="t('taskPlan.own')">
          <option v-for="one in own" :key="one.key" :value="one.key">{{ nameOf(one) }}</option>
        </optgroup>
        <optgroup :label="t('taskPlan.ours')">
          <option v-for="one in ours" :key="one.key" :value="one.key">{{ nameOf(one) }}</option>
          <option value="">{{ t("taskPlan.kind.EMPTY") }}</option>
        </optgroup>
      </select>
    </label>

    <template v-if="chosen">
      <p v-if="!chosen.fits" class="task-plan__note">{{ t("taskPlan.otherKind") }}</p>
      <fieldset>
        <legend>{{ t("taskPlan.parts") }}</legend>
        <label v-for="part in offered" :key="part.key" class="task-plan__part">
          <input v-model="parts" type="checkbox" :value="part.key" :data-testid="`plan-part-${part.key}`" />
          <span>{{ t(`taskPlan.part.${part.key}`, { n: part.n }) }}<small v-if="part.note">{{ part.note }}</small></span>
        </label>
      </fieldset>
      <details v-if="chosen.tasks.length && parts.includes('TASKS')">
        <summary>{{ t("taskPlan.show") }}</summary>
        <ol>
          <li v-for="(task, i) in chosen.tasks" :key="i">{{ task.title }} <small>{{ task.date ? formatDay(task.date, locale) : t("agencyTasks.noDate") }}</small></li>
        </ol>
      </details>
      <details v-if="chosen.program.length && parts.includes('AGENDA')">
        <summary>{{ t("taskPlan.showProgram") }}</summary>
        <ol><li v-for="(row, i) in chosen.program" :key="i">{{ row.time }} {{ row.text }}</li></ol>
      </details>
    </template>

    <p v-if="error" class="task-plan__error" role="alert">{{ error }}</p>
    <div v-if="plan.active" class="task-plan__actions">
      <ButtonMain v-if="chosen" variant="main" :disabled="busy || !parts.length" data-testid="plan-template" @click="choose(() => eventTemplatesService.apply(eventId, key, parts))">
        {{ t("taskPlan.useTemplate") }}
      </ButtonMain>
      <ButtonMain v-else variant="main" :disabled="busy" data-testid="plan-empty" @click="choose(() => taskBoardService.choosePlan(eventId, 'EMPTY'))">
        {{ t("taskPlan.useEmpty") }}
      </ButtonMain>
      <button v-if="chosen?.name" type="button" class="task-plan__drop" :disabled="busy" data-testid="plan-drop" @click="drop">{{ t("taskPlan.drop") }}</button>
    </div>
    <template v-else>
      <p>{{ t("taskPlan.draft") }}</p>
      <RouterLink :to="`/${locale}/dashboard/events/settings`">{{ t("taskPlan.toActivate") }}</RouterLink>
    </template>
  </section>
</template>

<script setup>
/** What an agency's event could start with; nothing is written until a template is chosen, once (AG-42, AG-64). */
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import ButtonMain from "@/components/generic/ButtonMain.vue";
import { confirmDialog } from "@/composables/useConfirm";
import { eventTemplatesService } from "@/services/eventTemplates.service";
import { taskBoardService } from "@/services/taskBoard.service";
import { getErrorMessage } from "@/services/apiError";
import { formatDay } from "@/utils/agencyFormat";

const props = defineProps({ eventId: { type: String, required: true } });
const emit = defineEmits(["chosen"]);
const { t, locale } = useI18n();

const plan = ref(null);
const key = ref("");
const parts = ref([]);
const busy = ref(false);
const error = ref("");

const own = computed(() => plan.value.options.filter((one) => one.name));
const ours = computed(() => plan.value.options.filter((one) => !one.name));
const chosen = computed(() => plan.value?.options.find((one) => one.key === key.value) ?? null);
const nameOf = (one) => one.name || t(`taskPlan.kind.${one.key}`);
const offered = computed(() => [
  { key: "TASKS", n: chosen.value.tasks.length },
  { key: "BUDGET", n: chosen.value.categories.length, note: chosen.value.categories.map((one) => t(`budget.categoryNames.${one}`)).join(", ") },
  { key: "AGENDA", n: chosen.value.program.length, note: t("taskPlan.teamOnly") },
].filter((part) => part.n && plan.value.parts.includes(part.key)));

// A part the event already has something in is not added to it unless asked for.
watch(chosen, (now) => {
  parts.value = now ? offered.value.map((part) => part.key).filter((part) => !plan.value.filled.includes(part)) : [];
});

async function read(id, pick) {
  const found = await eventTemplatesService.view(id).catch(() => null);
  if (id !== props.eventId) return;
  plan.value = found?.options ? found : null;
  key.value = found?.options?.find((one) => (pick ? pick(one) : one.fits))?.key ?? "";
}
watch(() => props.eventId, (id) => {
  plan.value = null;
  key.value = "";
  read(id);
}, { immediate: true });

async function choose(write) {
  busy.value = true;
  error.value = "";
  try {
    await write();
    plan.value = null;
    emit("chosen");
  } catch (failure) {
    error.value = getErrorMessage(failure);
  } finally {
    busy.value = false;
  }
}

async function drop() {
  if (!(await confirmDialog(t("taskPlan.confirmDrop", { name: chosen.value.name }), { danger: true }))) return;
  busy.value = true;
  error.value = "";
  try {
    await eventTemplatesService.archive(key.value);
    await read(props.eventId);
  } catch (failure) {
    error.value = getErrorMessage(failure);
  } finally {
    busy.value = false;
  }
}
</script>

<style scoped>
.task-plan { display: grid; gap: 10px; margin-bottom: 16px; }
.task-plan h2, .task-plan p { margin: 0; }
.task-plan h2 { font-size: 18px; }
.task-plan__pick { display: grid; gap: 6px; max-width: 420px; font-weight: 600; }
.task-plan__pick select { width: 100%; min-height: 44px; padding: 8px 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--card); color: var(--ink); font: inherit; font-weight: 400; }
.task-plan fieldset { display: grid; gap: 4px; min-width: 0; margin: 0; padding: 0; border: 0; }
.task-plan legend { padding: 0; font-weight: 600; }
.task-plan__part { display: flex; align-items: flex-start; gap: 10px; padding: 8px 0; }
.task-plan__part input { flex: none; width: 20px; height: 20px; margin: 0; }
.task-plan__part small { display: block; white-space: normal; }
.task-plan__note { color: var(--gold-deep); font-weight: 600; }
.task-plan summary { min-height: 44px; display: flex; align-items: center; cursor: pointer; text-decoration: underline; }
.task-plan ol { max-height: 320px; overflow: auto; margin: 0; padding-left: 28px; }
.task-plan small { opacity: 0.75; }
.task-plan__actions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.task-plan__drop { min-height: 44px; border: 0; background: none; color: inherit; font: inherit; text-decoration: underline; cursor: pointer; }
.task-plan__error { color: var(--error); }
</style>
