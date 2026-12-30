<template>
  <div class="preview">
    <p class="summary" data-testid="import-summary">
      {{ t("guestImport.summary", { created: preview.newCount, existing: preview.existingCount, errors: preview.errorCount }) }}
    </p>

    <div class="filters" role="group" :aria-label="t('guestImport.filter')">
      <button
        v-for="option in filters"
        :key="option.value"
        type="button"
        class="filter"
        :class="{ 'filter--on': filter === option.value }"
        :aria-pressed="filter === option.value"
        :data-testid="`import-filter-${option.value}`"
        @click="setFilter(option.value)"
      >
        {{ option.label }} ({{ option.count }})
      </button>
    </div>

    <table class="rows">
      <thead>
        <tr>
          <th scope="col">{{ t("guestImport.col.row") }}</th>
          <th scope="col">{{ t("guestImport.col.name") }}</th>
          <th scope="col">{{ t("guestImport.col.contact") }}</th>
          <th scope="col">{{ t("guestImport.col.table") }}</th>
          <th scope="col">{{ t("guestImport.col.status") }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in pageRows" :key="row.rowNumber" data-testid="import-row">
          <td class="num"><span class="cell-label">{{ t("guestImport.col.row") }}</span>{{ row.rowNumber }}</td>
          <td class="name">
            {{ row.name || "—" }}
            <span v-if="row.child" class="tag">{{ t("guests.isChild") }}</span>
            <span v-if="row.companions" class="tag">{{ t("guestImport.companions", { n: row.companions }, row.companions) }}</span>
            <span v-if="row.reply" class="tag">{{ t(`guestImport.reply.${row.reply}`) }}</span>
            <div v-if="row.householdName" class="household">{{ row.householdName }}</div>
          </td>
          <td class="contact">
            <div v-if="row.email">{{ row.email }}</div>
            <div v-if="row.phone">{{ row.phone }}</div>
          </td>
          <td class="table-name">{{ row.tableName }}</td>
          <td>
            <span class="status" :class="`status--${row.status.toLowerCase()}`">{{ t(`guestImport.status.${row.status}`) }}</span>
            <ul v-if="row.issues.length" class="issues">
              <li v-for="issue in row.issues" :key="issue.code">{{ issueText(issue) }}</li>
            </ul>
          </td>
        </tr>
      </tbody>
    </table>

    <ListPager
      v-if="shown.length > PAGE_SIZE"
      :page="page"
      :total-pages="totalPages"
      :from="(page - 1) * PAGE_SIZE + 1"
      :to="Math.min(page * PAGE_SIZE, shown.length)"
      :total="shown.length"
      @update:page="page = $event"
    />
  </div>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import ListPager from "@/components/ui/ListPager.vue";

const PAGE_SIZE = 50;
/** What needs a decision comes first. */
const ORDER = { ERROR: 0, NEW: 1, EXISTS: 1 };

const props = defineProps({
  preview: { type: Object, required: true },
});

const { t } = useI18n();
const filter = ref("ALL");
const page = ref(1);

const filters = computed(() => [
  { value: "ALL", label: t("guestImport.all"), count: props.preview.rows.length },
  { value: "NEW", label: t("guestImport.status.NEW"), count: props.preview.newCount },
  { value: "EXISTS", label: t("guestImport.status.EXISTS"), count: props.preview.existingCount },
  { value: "ERROR", label: t("guestImport.status.ERROR"), count: props.preview.errorCount },
]);

const shown = computed(() =>
  props.preview.rows
    .filter((row) => filter.value === "ALL" || row.status === filter.value)
    .sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.rowNumber - b.rowNumber)
);
const totalPages = computed(() => Math.max(1, Math.ceil(shown.value.length / PAGE_SIZE)));
const pageRows = computed(() => shown.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE));

function setFilter(value) {
  filter.value = value;
  page.value = 1;
}

watch(() => props.preview, () => setFilter("ALL"));

function issueText({ code, params }) {
  const inFile = ["SHARED_CONTACT", "NAMESAKE"].includes(code) && params.row;
  const key = inFile ? `${code}_ROW` : code;
  return t(`guestImport.issues.${key}`, params);
}
</script>

<style scoped>
.preview { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }

.summary { margin: 0; font-weight: 700; color: var(--ink); }

.filters { display: flex; flex-wrap: wrap; gap: 8px; }

.filter {
  min-height: 36px;
  padding: 6px 12px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--surface);
  color: var(--ink);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}

.filter--on { border-color: var(--brand-strong); font-weight: 700; box-shadow: inset 0 0 0 1px var(--brand-strong); }
.filter:focus-visible { outline: 3px solid var(--brand-strong); outline-offset: 2px; }

.rows { width: 100%; border-collapse: collapse; font-size: 13px; color: var(--ink); }

.rows th {
  text-align: left;
  padding: 8px;
  font-size: 12px;
  color: var(--ink-3);
  border-bottom: 1px solid var(--line);
}

.rows td { padding: 8px; vertical-align: top; border-bottom: 1px solid var(--line); overflow-wrap: anywhere; }
.num { white-space: nowrap; color: var(--ink-3); }
.name { font-weight: 600; }
.household { font-size: 12px; font-weight: 400; color: var(--ink-3); }
.cell-label { display: none; }

.tag { display: inline-block; white-space: nowrap; margin-left: 6px; padding: 1px 7px; border: 1px solid var(--line); border-radius: 999px; font-size: 11px; font-weight: 500; }

.status { font-weight: 700; white-space: nowrap; }
.status--error { color: var(--error); }
.status--exists { color: var(--ink-3); }
.status--new { color: var(--brand-strong); }

.issues { margin: 4px 0 0; padding: 0; list-style: none; font-size: 12px; color: var(--ink-3); }

@media (max-width: 640px) {
  .rows thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .rows, .rows tbody { display: block; }
  .rows tr { display: block; padding: 10px 12px; margin-bottom: 8px; border: 1px solid var(--line); border-radius: 12px; }
  .rows td { display: block; padding: 2px 0; border: 0; }
  .rows td:empty { display: none; }
  .cell-label { display: inline; margin-right: 4px; }
}
</style>
