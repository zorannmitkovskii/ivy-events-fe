<template>
  <BaseModal :open="open" :title="t('eventChange.cancelTitle')" @close="$emit('close')">
    <form id="cancel-event-form" class="cancel" @submit.prevent="save">
      <p>{{ t("eventChange.cancelKeeps") }}</p>
      <p>{{ t("eventChange.cancelSilent") }}</p>
      <EventImpact v-if="impact" :impact="impact" cancelling />
      <div class="cancel__field">
        <label for="cancel-reason">{{ t("eventChange.reason") }}</label>
        <textarea id="cancel-reason" v-model="reason" rows="3" maxlength="500" />
      </div>
      <label class="cancel__sure">
        <input v-model="sure" type="checkbox" data-testid="cancel-sure" />
        <span>{{ t("eventChange.sure") }}</span>
      </label>
      <p v-if="error" class="cancel__error" role="alert">{{ error }}</p>
    </form>
    <template #footer>
      <ButtonMain variant="outline" type="button" @click="$emit('close')">{{ t("eventChange.keep") }}</ButtonMain>
      <ButtonMain variant="danger" type="submit" form="cancel-event-form" :disabled="!sure || saving" data-testid="cancel-save">
        {{ t(saving ? "eventChange.saving" : "eventChange.cancelSave") }}
      </ButtonMain>
    </template>
  </BaseModal>
</template>

<script setup>
/** Calling the event off: said out loud what stays, what stops and that nobody is told (AG-48). */
import { ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import BaseModal from "@/components/ui/BaseModal.vue";
import ButtonMain from "@/components/generic/ButtonMain.vue";
import EventImpact from "./EventImpact.vue";
import { eventChangeService } from "@/services/eventChange.service";
import { getErrorMessage } from "@/services/apiError";

const props = defineProps({
  open: { type: Boolean, default: false },
  eventId: { type: String, required: true },
  impact: { type: Object, default: null },
});
const emit = defineEmits(["close", "done"]);
const { t } = useI18n();

const reason = ref("");
const sure = ref(false);
const saving = ref(false);
const error = ref("");

watch(() => props.open, () => {
  reason.value = "";
  sure.value = false;
  error.value = "";
});

async function save() {
  if (!sure.value || saving.value) return;
  saving.value = true;
  error.value = "";
  try {
    emit("done", await eventChangeService.cancel(props.eventId, reason.value.trim() || null));
  } catch (failure) {
    error.value = getErrorMessage(failure);
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped>
.cancel { display: grid; gap: 14px; }
.cancel p { margin: 0; }
.cancel__field { display: grid; gap: 6px; }
.cancel__field label { font-weight: 700; }
.cancel__field textarea { width: 100%; padding: 10px 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--card); color: inherit; font: inherit; }
.cancel__sure { display: flex; align-items: flex-start; gap: 10px; min-height: 44px; padding: 8px 0; cursor: pointer; }
.cancel__sure input { flex: none; width: 20px; height: 20px; margin: 1px 0 0; }
.cancel__error { color: var(--danger, #a4312a); }
</style>
