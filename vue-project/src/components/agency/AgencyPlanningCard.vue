<template>
  <section v-if="planning?.state && (!draftOnly || planning.state === 'DRAFT' || wasDraft)" class="s-card s-card-pad planning" data-testid="agency-planning">
    <h2 class="planning__title">{{ t("agencyPlanning.title") }}</h2>
    <p>
      <b data-testid="planning-state">{{ t(`agencyPlanning.state.${planning.state}`) }}</b>
      · {{ usage }}
    </p>
    <p class="planning__hint">{{ t(`agencyPlanning.hint.${planning.state}`) }}</p>

    <template v-if="full">
      <p role="status" data-testid="planning-full">{{ t("agencyPlanning.full", { limit: planning.limit }) }}</p>
      <p class="planning__links">
        <RouterLink :to="`/${locale}/agency/events`">{{ t("agencyPlanning.toEvents") }}</RouterLink>
        <RouterLink :to="`/${locale}/contact`">{{ t("agencyPlanning.toUpgrade") }}</RouterLink>
      </p>
    </template>

    <template v-if="blocks.length && !draftOnly">
      <p id="archive-blocks">{{ t("agencyPlanning.cannotArchive") }}</p>
      <ul class="planning__blocks" aria-labelledby="archive-blocks" data-testid="archive-blocks">
        <li v-for="block in blocks" :key="block">{{ t(`agencyPlanning.block.${block}`) }}</li>
      </ul>
    </template>

    <div v-if="!draftOnly" data-testid="event-services">
      <h3 class="planning__sub">{{ t("agencyPlanning.services") }}</h3>
      <ul v-if="services.length" class="planning__blocks">
        <li v-for="(service, i) in services" :key="i">{{ service }}</li>
      </ul>
      <p v-else>{{ t("agencyPlanning.noServices") }}</p>
      <p class="planning__hint">{{ t("agencyPlanning.servicesApart") }}</p>
    </div>

    <div v-if="action === 'archive' && (left?.tasks?.length || left?.services?.length)" data-testid="archive-left">
      <h3 class="planning__sub">{{ t("eventFinish.beforeArchive") }}</h3>
      <OpenWork :state="left" />
    </div>

    <p v-if="error" class="planning__error" role="alert">{{ error }}</p>
    <ButtonMain v-if="action" variant="main" :disabled="busy" data-testid="planning-action" @click="run">
      {{ t(`agencyPlanning.${action}`) }}
    </ButtonMain>
  </section>
</template>

<script setup>
/** Whether this event takes a place in the agency's package, and the one step from here (AG-05). */
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import OpenWork from "@/components/dashboard/finish/OpenWork.vue";
import ButtonMain from "@/components/generic/ButtonMain.vue";
import { eventFinishService } from "@/services/eventFinish.service";
import { agencyPlanningService } from "@/services/planning.agency";
import { confirmDialog } from "@/composables/useConfirm";
import { dayText } from "@/composables/useAdminNames";
import { eventPackages } from "@/store/eventPackages.store";
import { getErrorMessage } from "@/services/apiError";

const props = defineProps({
  eventId: { type: String, required: true },
  /** Beside the guests: offered while the event waits to be activated, and silent otherwise (AG-07). */
  draftOnly: { type: Boolean, default: false },
});
const { t, locale } = useI18n();

const planning = ref(null);
const wasDraft = ref(false);
/** What is not done yet, read before the event is put away (AG-108). */
const left = ref(null);
const busy = ref(false);
const error = ref("");

const usage = computed(() => planning.value.limit == null
  ? t("agencyPlanning.usedNoLimit", { used: planning.value.used })
  : t("agencyPlanning.used", { used: planning.value.used, limit: planning.value.limit }));

const full = computed(() => planning.value.state !== "ACTIVE"
  && planning.value.limit != null && planning.value.used >= planning.value.limit);

/** Why the event cannot be archived yet (AG-49). */
const blocks = computed(() => (planning.value.mayManage && planning.value.state === "ACTIVE" ? planning.value.archiveBlocks ?? [] : []));

/** What was bought for the event has its own end, whatever becomes of the agency's package (AG-14). */
const services = computed(() => (eventPackages.eventId === props.eventId ? eventPackages.services : []).map((one) => {
  const name = t(`adminRevenue.packages.${one.type}`);
  if (one.status === "READ_ONLY") return t("agencyPlanning.serviceReadOnly", { name });
  return one.accessUntil ? t("agencyPlanning.serviceUntil", { name, date: dayText(one.accessUntil.slice(0, 10), locale.value) }) : name;
}));

const action = computed(() => {
  if (!planning.value?.mayManage) return "";
  if (planning.value.state === "ACTIVE") return planning.value.mayArchive ? "archive" : "";
  if (full.value) return "";
  return planning.value.state === "DRAFT" ? "activate" : "restore";
});

watch(() => props.eventId, async (id) => {
  planning.value = null;
  wasDraft.value = false;
  error.value = "";
  // Not an agency's event, or nothing to say about it: the card stays away.
  const found = await agencyPlanningService.get(id).catch(() => null);
  if (id !== props.eventId) return;
  planning.value = found;
  wasDraft.value = found?.state === "DRAFT";
}, { immediate: true });

watch(action, async (now) => {
  left.value = null;
  if (now !== "archive" || props.draftOnly) return;
  const id = props.eventId;
  const found = await eventFinishService.state(id).catch(() => null);
  if (id === props.eventId) left.value = found;
}, { immediate: true });

async function run() {
  if (action.value === "archive" && !(await confirmDialog(t("agencyPlanning.confirmArchive"), { confirmLabel: t("agencyPlanning.archive") }))) return;
  busy.value = true;
  error.value = "";
  try {
    planning.value = await agencyPlanningService[action.value](props.eventId);
  } catch (failure) {
    error.value = getErrorMessage(failure);
  } finally {
    busy.value = false;
  }
}
</script>

<style scoped>
.planning { display: grid; gap: 10px; justify-items: start; margin-top: 16px; }
.planning p { margin: 0; }
.planning__title { margin: 0; font-size: 18px; }
.planning__sub { margin: 0 0 6px; font-size: 16px; }
.planning__hint { opacity: 0.8; }
.planning__links { display: flex; flex-wrap: wrap; gap: 8px 20px; }
.planning__links a { min-height: 44px; display: inline-flex; align-items: center; text-decoration: underline; }
.planning__error { color: #a4312a; }
.planning__blocks {
  margin: 0;
  padding-left: 20px;
}
</style>
