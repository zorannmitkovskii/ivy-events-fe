<template>
  <BaseModal :open="open" :title="t('eventChange.postponeTitle')" @close="$emit('close')">
    <form id="postpone-form" class="postpone" @submit.prevent="save">
      <p>{{ t("eventChange.now", { date: day(impact?.date) }) }}</p>
      <div class="postpone__field">
        <label for="postpone-to">{{ t("eventChange.newDate") }}</label>
        <DateInput v-model="to" input-id="postpone-to" input-class="postpone__date" :invalid="!!problem" described-by="postpone-problem" />
        <p v-if="problem" id="postpone-problem" class="postpone__error" role="alert">{{ problem }}</p>
      </div>

      <p v-if="loading" role="status">{{ t("eventChange.loading") }}</p>
      <template v-else-if="ready">
        <fieldset v-if="relative.length || seen.replyDeadline || seen.menuDeadline" class="postpone__set" data-testid="postpone-relative">
          <legend>{{ t("eventChange.relative") }}</legend>
          <p>{{ t("eventChange.relativeHint") }}</p>
          <label v-if="seen.replyDeadline" class="postpone__line">
            <input v-model="moveReply" type="checkbox" data-testid="move-reply" />
            <span>{{ t("eventChange.replyDeadline") }}<small>{{ arrow(seen.replyDeadline) }}</small></span>
          </label>
          <label v-if="seen.menuDeadline" class="postpone__line">
            <input v-model="moveMenu" type="checkbox" data-testid="move-menu" />
            <span>{{ t("eventChange.menuDeadline") }}<small>{{ arrow(seen.menuDeadline) }}</small></span>
          </label>
          <label v-if="relative.length" class="postpone__line postpone__line--all">
            <input type="checkbox" :checked="chosen.length === relative.length" :indeterminate.prop="chosen.length > 0 && chosen.length < relative.length"
                   data-testid="move-all" @change="chosen = $event.target.checked ? relative.map((task) => task.id) : []" />
            <span>{{ t("eventChange.tasksChosen", { chosen: chosen.length, total: relative.length }) }}</span>
          </label>
          <details v-if="relative.length">
            <summary>{{ t("eventChange.showTasks") }}</summary>
            <label v-for="task in relative" :key="task.id" class="postpone__line">
              <input v-model="chosen" type="checkbox" :value="task.id" />
              <span>{{ task.title }}<small>{{ arrow(task) }}</small></span>
            </label>
          </details>
        </fieldset>

        <section v-if="fixed.length" data-testid="postpone-fixed">
          <h4>{{ t("eventChange.fixed") }}</h4>
          <p>{{ t("eventChange.fixedHint") }}</p>
          <ul>
            <li v-for="task in fixed" :key="task.id">{{ task.title }} · {{ day(task.date) }}</li>
          </ul>
        </section>
        <EventImpact :impact="seen" />
        <p>{{ t("eventChange.noMessage") }}</p>
      </template>
      <p v-if="error" class="postpone__error" role="alert">{{ error }}</p>
    </form>
    <template #footer>
      <ButtonMain variant="outline" type="button" @click="$emit('close')">{{ t("common.cancel") }}</ButtonMain>
      <ButtonMain variant="main" type="submit" form="postpone-form" :disabled="!ready || saving" data-testid="postpone-save">
        {{ t(saving ? "eventChange.saving" : "eventChange.postponeSave") }}
      </ButtonMain>
    </template>
  </BaseModal>
</template>

<script setup>
/** A new date for the event, with what follows it to tick and what does not to look at (AG-48). */
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import BaseModal from "@/components/ui/BaseModal.vue";
import ButtonMain from "@/components/generic/ButtonMain.vue";
import DateInput from "@/components/generic/DateInput.vue";
import EventImpact from "./EventImpact.vue";
import { useChangeDates } from "./useChangeDates";
import { eventChangeService } from "@/services/eventChange.service";
import { getErrorMessage } from "@/services/apiError";
import { todayISO } from "@/utils/date";

const props = defineProps({
  open: { type: Boolean, default: false },
  eventId: { type: String, required: true },
  impact: { type: Object, default: null },
  /** The date already typed on the settings form, if any. */
  suggested: { type: String, default: "" },
});
const emit = defineEmits(["close", "done"]);
const { t } = useI18n();
const { day } = useChangeDates();

const to = ref("");
const seen = ref(null);
const seenFor = ref("");
const chosen = ref([]);
const moveReply = ref(true);
const moveMenu = ref(true);
const loading = ref(false);
const saving = ref(false);
const error = ref("");

const problem = computed(() => {
  if (!to.value) return "";
  if (to.value === props.impact?.date) return t("eventChange.sameDate");
  return to.value < todayISO() ? t("eventChange.pastDate") : "";
});
const ready = computed(() => !!seen.value && seenFor.value === to.value && !problem.value && !loading.value);
const relative = computed(() => (seen.value?.tasks ?? []).filter((task) => task.movedTo));
const fixed = computed(() => (seen.value?.tasks ?? []).filter((task) => !task.movedTo));
const arrow = (line) => `${day(line.date)} → ${day(line.movedTo)}`;

watch(() => props.open, (open) => {
  if (!open) return;
  error.value = "";
  seen.value = null;
  seenFor.value = "";
  to.value = "";
  if (props.suggested && props.suggested !== props.impact?.date) to.value = props.suggested;
}, { immediate: true });

watch(to, async (value) => {
  error.value = "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "") || problem.value) return;
  loading.value = true;
  try {
    const found = await eventChangeService.impact(props.eventId, value);
    if (value !== to.value) return;
    // The first look ticks everything; another date keeps what was unticked.
    const kept = seen.value ? new Set(chosen.value) : null;
    seen.value = found;
    seenFor.value = value;
    chosen.value = relative.value.map((task) => task.id).filter((id) => !kept || kept.has(id));
  } catch (failure) {
    if (value === to.value) error.value = getErrorMessage(failure);
  } finally {
    if (value === to.value) loading.value = false;
  }
}, { immediate: true });

async function save() {
  if (!ready.value || saving.value) return;
  saving.value = true;
  error.value = "";
  try {
    emit("done", await eventChangeService.postpone(props.eventId, {
      from: seen.value.date,
      to: to.value,
      tasks: chosen.value,
      moveReplyDeadline: !!seen.value.replyDeadline && moveReply.value,
      moveMenuDeadline: !!seen.value.menuDeadline && moveMenu.value,
    }));
  } catch (failure) {
    error.value = failure?.errorCode === "BR_EVENT_DATE_CHANGED" ? t("eventChange.changedMeanwhile") : getErrorMessage(failure);
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped>
.postpone { display: grid; gap: 16px; }
.postpone p { margin: 0; }
.postpone h4 { margin: 0 0 4px; font-size: 15px; }
.postpone ul { margin: 4px 0 0; padding-left: 20px; overflow-wrap: anywhere; }
.postpone__field { display: grid; gap: 6px; max-width: 260px; }
.postpone__field label { font-weight: 700; }
.postpone :deep(.postpone__date) { width: 100%; min-height: 44px; padding: 8px 40px 8px 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--card); color: inherit; font: inherit; }
.postpone__set { min-width: 0; margin: 0; padding: 12px 14px; border: 1px solid var(--line); border-radius: 12px; }
.postpone__set legend { padding: 0 6px; font-weight: 700; }
.postpone__line { display: flex; align-items: flex-start; gap: 10px; min-height: 44px; padding: 8px 0; cursor: pointer; overflow-wrap: anywhere; }
.postpone__line input { flex: none; width: 20px; height: 20px; margin: 1px 0 0; }
.postpone__line small { display: block; opacity: 0.8; }
.postpone__line--all { font-weight: 700; }
.postpone summary { min-height: 44px; display: flex; align-items: center; cursor: pointer; text-decoration: underline; }
.postpone__error { color: var(--danger, #a4312a); }
</style>
