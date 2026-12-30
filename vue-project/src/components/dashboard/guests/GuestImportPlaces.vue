<template>
  <!-- What the agency's package allows, apart from what one file may hold. -->
  <p v-if="places" class="places" data-testid="import-places">
    <b>{{ t("guestImport.places.title") }}</b>
    {{ t("guestImport.places.guests") }}
    {{ places.limit == null
      ? t("agencyPlanning.usedNoLimit", { used: places.used })
      : t("agencyPlanning.used", { used: places.used, limit: places.limit }) }}.
    <template v-if="places.state === 'DRAFT'">
      {{ full ? t("agencyPlanning.full", { limit: places.limit }) : t("guestImport.places.draft") }}
    </template>
    <template v-else-if="places.state === 'ARCHIVED'">{{ t("guestImport.errors.BR_AGENCY_EVENT_ARCHIVED") }}</template>
  </p>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { agencyPlanningService } from "@/services/planning.agency";

const props = defineProps({ eventId: { type: String, default: "" } });

const { t } = useI18n();
/** null for an event that is not an agency's, and when it could not be read. */
const places = ref(null);
const full = computed(() => places.value.limit != null && places.value.used >= places.value.limit);

watch(() => props.eventId, async (id) => {
  places.value = null;
  if (!id) return;
  const found = await agencyPlanningService.get(id).catch(() => null);
  if (id === props.eventId && found?.state) places.value = found;
}, { immediate: true });
</script>

<style scoped>
.places { margin: 0; padding: 10px 14px; border-radius: 10px; background: var(--mist); font-size: 14px; }
</style>
