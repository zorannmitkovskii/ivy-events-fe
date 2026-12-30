<template>
  <section v-if="plan?.asked" class="s-card s-card-pad task-plan" data-testid="task-plan">
    <h2>{{ t("taskPlan.title") }}</h2>
    <p>{{ plan.suggestions.length ? t("taskPlan.intro", { n: plan.suggestions.length }) : t("taskPlan.introEmpty") }}</p>

    <details v-if="plan.suggestions.length">
      <summary>{{ t("taskPlan.show") }}</summary>
      <ol>
        <li v-for="(task, i) in plan.suggestions" :key="i">
          {{ task.title }} <small>{{ formatDay(task.usualDay, locale) }}</small>
        </li>
      </ol>
    </details>

    <p v-if="error" class="task-plan__error" role="alert">{{ error }}</p>
    <div v-if="plan.active" class="task-plan__actions">
      <ButtonMain v-if="plan.suggestions.length" variant="main" :disabled="busy" data-testid="plan-template" @click="choose('TEMPLATE')">
        {{ t("taskPlan.useTemplate", { n: plan.suggestions.length }) }}
      </ButtonMain>
      <ButtonMain variant="outline" :disabled="busy" data-testid="plan-empty" @click="choose('EMPTY')">
        {{ t("taskPlan.useEmpty") }}
      </ButtonMain>
    </div>
    <template v-else>
      <p>{{ t("taskPlan.draft") }}</p>
      <RouterLink :to="`/${locale}/dashboard/events/settings`">{{ t("taskPlan.toActivate") }}</RouterLink>
    </template>
  </section>
</template>

<script setup>
/** The tasks an agency's event could start with; nothing is written until one is chosen (AG-42). */
import { ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import ButtonMain from "@/components/generic/ButtonMain.vue";
import { taskBoardService } from "@/services/taskBoard.service";
import { getErrorMessage } from "@/services/apiError";
import { formatDay } from "@/utils/agencyFormat";

const props = defineProps({ eventId: { type: String, required: true } });
const emit = defineEmits(["chosen"]);
const { t, locale } = useI18n();

const plan = ref(null);
const busy = ref(false);
const error = ref("");
const unwrap = (response) => response?.data ?? response ?? null;

watch(() => props.eventId, async (id) => {
  plan.value = null;
  const found = await taskBoardService.plan(id).then(unwrap).catch(() => null);
  if (id === props.eventId) plan.value = found;
}, { immediate: true });

async function choose(choice) {
  busy.value = true;
  error.value = "";
  try {
    plan.value = unwrap(await taskBoardService.choosePlan(props.eventId, choice));
    emit("chosen");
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
.task-plan summary { min-height: 44px; display: flex; align-items: center; cursor: pointer; text-decoration: underline; }
.task-plan ol { max-height: 320px; overflow: auto; margin: 0; padding-left: 28px; }
.task-plan small { opacity: 0.75; white-space: nowrap; }
.task-plan__actions { display: flex; flex-wrap: wrap; gap: 10px; }
.task-plan__error { color: #a4312a; }
</style>
