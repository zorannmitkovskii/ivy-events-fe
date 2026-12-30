<template>
  <section v-if="choice?.team?.length" class="s-card s-card-pad lead" data-testid="lead-organizer">
    <h2>{{ t("leadOrganizer.title") }}</h2>
    <p class="lead__hint">{{ t("leadOrganizer.hint") }}</p>
    <label>
      <span>{{ t("leadOrganizer.label") }}</span>
      <select v-model="picked" :disabled="busy">
        <option v-if="!current" value="">{{ t("leadOrganizer.none") }}</option>
        <option v-for="person in choice.team" :key="person.id" :value="person.id">{{ person.name }}</option>
      </select>
    </label>
    <p v-if="error" class="lead__error" role="alert">{{ error }}</p>
    <p v-if="saved" role="status">{{ t("leadOrganizer.saved") }}</p>
    <ButtonMain v-if="picked && picked !== current" variant="main" :disabled="busy" data-testid="lead-save" @click="save">
      {{ t("leadOrganizer.save") }}
    </ButtonMain>
  </section>
</template>

<script setup>
/**
 * Who answers for this event, picked from the agency's working accounts by its
 * owner (AG-06). Somebody invited who has not accepted is not on the list.
 */
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import ButtonMain from "@/components/generic/ButtonMain.vue";
import { leadOrganizerService } from "@/services/leadOrganizer.service";
import { getErrorMessage } from "@/services/apiError";

const props = defineProps({ eventId: { type: String, required: true } });
const { t } = useI18n();

const choice = ref(null);
const picked = ref("");
const busy = ref(false);
const saved = ref(false);
const error = ref("");

/** Empty also when the lead has left the team since. */
const current = computed(() =>
  choice.value?.team.some((person) => person.id === choice.value.primaryOrganizerId)
    ? choice.value.primaryOrganizerId : "");

watch(() => props.eventId, async (id) => {
  choice.value = null;
  saved.value = false;
  error.value = "";
  const found = await leadOrganizerService.get(id).catch(() => null);
  if (id !== props.eventId) return;
  choice.value = found;
  picked.value = current.value;
}, { immediate: true });

async function save() {
  busy.value = true;
  saved.value = false;
  error.value = "";
  try {
    const { primaryOrganizerId } = await leadOrganizerService.assign(props.eventId, picked.value);
    choice.value = { ...choice.value, primaryOrganizerId };
    saved.value = true;
  } catch (failure) {
    error.value = getErrorMessage(failure);
  } finally {
    busy.value = false;
  }
}
</script>

<style scoped>
.lead { display: grid; gap: 10px; justify-items: start; margin-top: 16px; }
.lead h2, .lead p { margin: 0; }
.lead h2 { font-size: 18px; }
.lead__hint { opacity: 0.8; }
.lead label { display: grid; gap: 6px; width: min(100%, 360px); }
.lead select { min-height: 44px; padding: 0 12px; border: 1px solid var(--line, #ddd); border-radius: 10px; background: #fff; color: inherit; font: inherit; }
.lead__error { color: #a4312a; }
</style>
