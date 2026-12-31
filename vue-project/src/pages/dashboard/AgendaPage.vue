<script setup>
import { computed, onMounted } from "vue";
import { useI18n } from "vue-i18n";

import { useAgenda } from "@/composables/useAgenda.js";
import { withoutUnsavedExamples } from "@/utils/creationSteps";
import InvitationSectionPreview from "@/components/dashboard/InvitationSectionPreview.vue";
import ProgrammePanel from "@/components/agency/programme/ProgrammePanel.vue";
import { hasRole } from "@/services/auth.service";
import { onboardingStore } from "@/store/onboarding.store";

/**
 * "Програма" in the menu (TD-06 §6): what the invitation's programme holds,
 * read only. It is changed in the invitation's editor ("Edit in the
 * invitation", section=agendaList). The agency works by the same programme, so
 * for its staff the page is the whole day, theirs and the guests' (AG-103).
 */
const { t, te, locale } = useI18n();

const { loading, error, items, loadAgenda } = useAgenda();

// The programme in the invitation's order; the editor's examples never.
const rows = computed(() =>
  withoutUnsavedExamples(items.value, "agenda")
    .filter((i) => !i._example)
    .slice()
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || timeOf(a).localeCompare(timeOf(b)))
);

function timeOf(item) {
  if (item.time) return String(item.time).slice(0, 5);
  if (!item.dateTime) return "";
  const d = new Date(item.dateTime);
  if (isNaN(d)) return String(item.dateTime);
  return d.toLocaleString(locale.value, { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

const typeLabel = (item) => (item.type && te(`agenda.types.${item.type}`) ? t(`agenda.types.${item.type}`) : "");

// Items made from the agenda form have a type and no title of their own.
const titleOf = (item) => item.title || item.description || typeLabel(item) || "—";

// The server says PUBLIC; the labels predate it and say EVERYONE.
function visibilityOf(item) {
  const value = item.visibility === "PUBLIC" ? "EVERYONE" : item.visibility;
  return value && te(`agenda.visibility.${value}`) ? t(`agenda.visibility.${value}`) : "";
}

const forStaff = computed(() => (hasRole("AGENCY") || hasRole("AGENCY_MEMBER")) && Boolean(onboardingStore.eventId));

onMounted(() => { if (!forStaff.value) loadAgenda(); });
</script>

<template>
  <ProgrammePanel v-if="forStaff" :key="String(onboardingStore.eventId)" :event-id="String(onboardingStore.eventId)" />
  <InvitationSectionPreview
    v-else
    :title="t('agenda.title')"
    section="agendaList"
    :loading="loading"
    :error="error || ''"
    :empty="rows.length === 0"
    :empty-title="t('agenda.emptyTitle')"
  >
    <ol class="programme" data-testid="agenda-list">
      <li v-for="item in rows" :key="item.id" class="programme__row" data-testid="agenda-row">
        <span class="programme__time">{{ timeOf(item) || "—" }}</span>
        <div class="programme__body">
          <div class="item-title">{{ titleOf(item) }}</div>
          <div v-if="item.title && item.description" class="programme__desc">{{ item.description }}</div>
          <div v-if="item.location?.name || item.location?.addressLine" class="programme__place">
            {{ [item.location?.name, item.location?.addressLine].filter(Boolean).join(", ") }}
          </div>
        </div>
        <span v-if="visibilityOf(item)" class="programme__badge">{{ visibilityOf(item) }}</span>
      </li>
    </ol>
  </InvitationSectionPreview>
</template>

<style scoped>
.programme {
  margin: 0;
  padding: 0;
  list-style: none;
  background: var(--dash-cream-card);
  border-radius: var(--dash-radius);
  border: 1px solid var(--dash-cream-border);
  box-shadow: var(--dash-shadow-sm);
}
.programme__row {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  padding: 14px 20px;
  border-top: 1px solid var(--dash-cream-border);
}
.programme__row:first-child { border-top: none; }
.programme__time { flex: none; min-width: 52px; font-weight: 700; font-variant-numeric: tabular-nums; color: var(--dash-ink, #1f2a24); }
.programme__body { flex: 1; min-width: 0; }
.item-title { font-weight: 600; font-size: 14px; color: var(--neutral-900); overflow-wrap: anywhere; }
.programme__desc, .programme__place { margin-top: 2px; font-size: 13px; color: var(--dash-muted); overflow-wrap: anywhere; }
.programme__badge {
  flex: none;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  background: var(--dash-sage-ghost, #eef2ec);
  color: var(--dash-sage-dark, #3b5a45);
}
@media (max-width: 480px) {
  .programme__row { flex-wrap: wrap; padding: 12px 14px; }
}
</style>
