<template>
  <div class="card">
    <div class="card-header">
      <div class="card-title">{{ t("overview.tablesAssigned") }}</div>
      <router-link :to="tablesLink" class="card-action">{{ t("overview.viewDetails") }} &rarr;</router-link>
    </div>

    <div v-if="!displayTables.length" class="seating-empty" data-testid="no-tables">
      <span>{{ t("overview.noTablesYet") }}</span>
      <router-link :to="tablesLink" class="card-action">{{ t("overview.addFirstTable") }} &rarr;</router-link>
    </div>
    <div v-else class="seating-visual">
      <div v-for="(tbl, i) in displayTables" :key="i" class="table-visual-row">
        <div class="table-name">{{ tbl.name }}</div>
        <div class="table-capacity-bar">
          <div class="tcb-fill" :style="{ width: tbl.pct + '%', background: tbl.gradient }"></div>
        </div>
        <div class="table-count">{{ tbl.assigned }}/{{ tbl.max }}</div>
      </div>
    </div>

    <router-link v-if="declinedSeated" :to="tablesLink" class="to-free" data-testid="overview-to-free">{{ t("tables.toFreeNote", { n: declinedSeated }, declinedSeated) }}</router-link>

    <div class="mini-stats">
      <div class="mini-stat">
        <div class="mini-stat-num" style="color: var(--dash-sage);">{{ assignedGuests }}</div>
        <div class="mini-stat-lbl">{{ t("overview.seated") }}</div>
      </div>
      <div class="mini-stat">
        <div class="mini-stat-num" style="color: var(--dash-blush);">{{ unseated }}</div>
        <div class="mini-stat-lbl">{{ t("overview.unseated") }}</div>
      </div>
      <div class="mini-stat">
        <div class="mini-stat-num">{{ total }}</div>
        <div class="mini-stat-lbl">{{ t("overview.tables") }}</div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from "vue";
import { useRoute } from "vue-router";
import { useI18n } from "vue-i18n";

const { t } = useI18n();
const route = useRoute();
const lang = computed(() => route.params.lang || "mk");
const tablesLink = computed(() => `/${lang.value}/dashboard/events/tables`);

const props = defineProps({
  assigned: Number,
  total: Number,
  assignedGuests: { type: Number, default: 0 },
  totalGuests: { type: Number, default: 0 },
  declinedGuests: { type: Number, default: 0 },
  tables: { type: Array, default: () => [] }
});

const declinedSeated = computed(() => props.tables.reduce((sum, table) => sum + (table.declinedGuests || 0), 0));
// Who declined needs no place, whether they still hold one or not.
const unseated = computed(() => Math.max(
  (props.totalGuests || 0) - (props.declinedGuests || 0) - (props.assignedGuests || 0) + declinedSeated.value, 0));

const GRADIENTS = [
  "linear-gradient(90deg, var(--dash-sage-light), var(--dash-sage))",
  "linear-gradient(90deg, var(--dash-sage-light), var(--dash-sage))",
  "linear-gradient(90deg, var(--dash-gold-pale), var(--dash-gold))",
  "linear-gradient(90deg, var(--dash-gold-pale), var(--dash-gold))",
  "linear-gradient(90deg, #f5d0cc, var(--dash-blush))",
];

const displayTables = computed(() => {
  if (props.tables?.length) {
    return props.tables.slice(0, 6).map((tbl, i) => ({
      // The server calls it `title`; "Table 1" was printed for every table.
      name: tbl.title || tbl.name || t("overview.tableNum", { n: i + 1 }),
      assigned: tbl.assignedGuests || 0,
      max: tbl.maxGuest || 10,
      pct: tbl.maxGuest ? Math.round((tbl.assignedGuests / tbl.maxGuest) * 100) : 0,
      gradient: GRADIENTS[i % GRADIENTS.length]
    }));
  }
  // No tables: say so. Two made-up "Table 1/2 · 0/10" rows read as real
  // tables on an event that had none (production, 20.12).
  return [];
});
</script>

<style scoped>
/* The rest of the card is styled in dashboard.css (.seating-visual, .mini-stat). */
.to-free {
  display: block;
  margin: 10px 0;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.4;
  color: #8a4b00;
}
.seating-empty {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 0 14px;
  font-size: 13px;
  color: var(--dash-muted);
}
</style>
