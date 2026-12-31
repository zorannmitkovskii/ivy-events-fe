<template>
  <section v-if="impact" class="s-card s-card-pad change" data-testid="event-change">
    <h2 class="change__title">{{ t("eventChange.title") }}</h2>
    <template v-if="impact.cancelledAt">
      <p role="status" data-testid="event-cancelled"><b>{{ t("eventChange.cancelled", { date: moment(impact.cancelledAt) }) }}</b></p>
      <p v-if="impact.cancellationReason">{{ t("eventChange.reasonWas", { reason: impact.cancellationReason }) }}</p>
      <p>{{ t("eventChange.cancelledHint") }}</p>
      <ButtonMain variant="main" :disabled="busy" data-testid="event-reinstate" @click="reinstate">{{ t("eventChange.reinstate") }}</ButtonMain>
    </template>
    <template v-else>
      <p>{{ t("eventChange.hint") }}</p>
      <div class="change__actions">
        <ButtonMain v-if="impact.date" variant="outline" data-testid="event-postpone" @click="postponing = true">{{ t("eventChange.postpone") }}</ButtonMain>
        <ButtonMain variant="outline" data-testid="event-cancel" @click="cancelling = true">{{ t("eventChange.cancel") }}</ButtonMain>
      </div>
    </template>
    <p v-if="error" role="alert" class="change__error">{{ error }}</p>
    <PostponeDialog :open="postponing" :event-id="eventId" :impact="impact" :suggested="suggested" @close="closePostpone" @done="done" />
    <CancelEventDialog :open="cancelling" :event-id="eventId" :impact="impact" @close="cancelling = false" @done="done" />
  </section>
</template>

<script setup>
/** Putting the event off, calling it off and bringing it back (AG-48). Not there for who may not manage it. */
import { ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import ButtonMain from "@/components/generic/ButtonMain.vue";
import PostponeDialog from "./PostponeDialog.vue";
import CancelEventDialog from "./CancelEventDialog.vue";
import { useChangeDates } from "./useChangeDates";
import { eventChangeService } from "@/services/eventChange.service";
import { confirmDialog } from "@/composables/useConfirm";
import { getErrorMessage } from "@/services/apiError";

const props = defineProps({ eventId: { type: String, required: true } });
const emit = defineEmits(["changed", "closed"]);
const { t } = useI18n();
const { moment } = useChangeDates();

const impact = ref(null);
const suggested = ref("");
const postponing = ref(false);
const cancelling = ref(false);
const busy = ref(false);
const error = ref("");

watch(() => props.eventId, async (id) => {
  impact.value = null;
  const found = await eventChangeService.impact(id).catch(() => null);
  if (id === props.eventId) impact.value = found;
}, { immediate: true });

function done(now) {
  const moved = postponing.value;
  impact.value = now;
  postponing.value = cancelling.value = false;
  suggested.value = "";
  emit("changed", { impact: now, moved });
}

function closePostpone() {
  postponing.value = false;
  suggested.value = "";
  emit("closed");
}

async function reinstate() {
  if (!(await confirmDialog(t("eventChange.confirmReinstate"), { confirmLabel: t("eventChange.reinstate") }))) return;
  busy.value = true;
  error.value = "";
  try {
    done(await eventChangeService.reinstate(props.eventId));
  } catch (failure) {
    error.value = getErrorMessage(failure);
  } finally {
    busy.value = false;
  }
}

/**
 * The settings form asks before it saves another date: whether this card takes it over.
 */
function takeOver(date) {
  if (!impact.value?.date || impact.value.cancelledAt || !date || date === impact.value.date) return false;
  suggested.value = date;
  postponing.value = true;
  return true;
}
defineExpose({ takeOver });
</script>

<style scoped>
.change { display: grid; gap: 10px; justify-items: start; margin-top: 16px; }
.change p { margin: 0; overflow-wrap: anywhere; }
.change__title { margin: 0; font-size: 18px; }
.change__actions { display: flex; flex-wrap: wrap; gap: 10px; }
.change__error { color: var(--danger, #a4312a); }
</style>
