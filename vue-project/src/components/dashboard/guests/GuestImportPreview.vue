<template>
  <div class="preview">
    <p class="summary" data-testid="import-summary">
      {{ t("guestImport.summary", { created: counts.NEW, existing: counts.EXISTS, errors: counts.ERROR }) }}
      <template v-if="asked.length">· {{ t("guestImport.skipped", { n: skipped }) }}</template>
    </p>

    <!-- The same name is not the same person: the organizer says. -->
    <fieldset v-if="asked.length" class="asked" :disabled="disabled" data-testid="import-duplicates">
      <legend>{{ t("guestImport.duplicates.title", { n: asked.length }) }}</legend>
      <p>{{ t("guestImport.duplicates.body") }}</p>
      <div class="filters">
        <button
          v-for="choice in CHOICES"
          :key="choice"
          type="button"
          class="filter"
          :data-testid="`import-all-${choice}`"
          @click="$emit('decide', asked, choice)"
        >
          {{ t(`guestImport.duplicates.all.${choice}`) }}
        </button>
      </div>
    </fieldset>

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
            <span class="status" :class="`status--${statusOf(row).toLowerCase()}`">{{ t(`guestImport.status.${statusOf(row)}`) }}</span>
            <ul v-if="row.issues.length" class="issues">
              <li v-for="issue in row.issues" :key="issue.code">{{ issueText(issue) }}</li>
            </ul>
            <select
              v-if="row.choice"
              class="choice"
              :value="choiceOf(row)"
              :disabled="disabled"
              :aria-label="t('guestImport.duplicates.label', { name: row.name, row: row.rowNumber })"
              :data-testid="`import-choice-${row.rowNumber}`"
              @change="$emit('decide', [row], $event.target.value)"
            >
              <option v-for="choice in CHOICES" :key="choice" :value="choice">{{ t(`guestImport.duplicates.choice.${choice}`) }}</option>
            </select>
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
const place = (row) => (row.status === "ERROR" ? 0 : row.choice ? 1 : 2);
const CHOICES = ["SKIP", "LINK", "ADD"];

const props = defineProps({
  preview: { type: Object, required: true },
  /** What was decided here for possible duplicates, by row number. */
  decisions: { type: Object, default: () => ({}) },
  disabled: { type: Boolean, default: false },
});
defineEmits(["decide"]);

const { t } = useI18n();
const filter = ref("ALL");
const page = ref(1);

const choiceOf = (row) => props.decisions[row.rowNumber] ?? row.choice;
/** What the row will do, with what was decided for it. */
function statusOf(row) {
  if (row.status === "ERROR" || !row.choice) return row.status;
  return { SKIP: "SKIPPED", LINK: "EXISTS", ADD: "NEW" }[choiceOf(row)];
}
const asked = computed(() => props.preview.rows.filter((row) => row.choice));
const counts = computed(() => {
  const found = { NEW: 0, EXISTS: 0, ERROR: 0, SKIPPED: 0 };
  for (const row of props.preview.rows) found[statusOf(row)] += 1;
  return found;
});
const skipped = computed(() => counts.value.SKIPPED);

const filters = computed(() => [
  { value: "ALL", label: t("guestImport.all"), count: props.preview.rows.length },
  { value: "NEW", label: t("guestImport.status.NEW"), count: counts.value.NEW },
  { value: "EXISTS", label: t("guestImport.status.EXISTS"), count: counts.value.EXISTS },
  { value: "ERROR", label: t("guestImport.status.ERROR"), count: counts.value.ERROR },
  ...(asked.value.length ? [{ value: "ASKED", label: t("guestImport.duplicates.filter"), count: asked.value.length }] : []),
]);

const shown = computed(() =>
  props.preview.rows
    .filter((row) => filter.value === "ALL" || (filter.value === "ASKED" ? row.choice : statusOf(row) === filter.value))
    .sort((a, b) => place(a) - place(b) || a.rowNumber - b.rowNumber)
);
const totalPages = computed(() => Math.max(1, Math.ceil(shown.value.length / PAGE_SIZE)));
const pageRows = computed(() => shown.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE));

function setFilter(value) {
  filter.value = value;
  page.value = 1;
}

watch(() => props.preview, () => setFilter("ALL"));

function issueText({ code, params }) {
  const inFile = ["SHARED_CONTACT", "NAMESAKE", "NAME_ONLY"].includes(code) && params.row;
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
.status--skipped { color: var(--ink-3); }
.asked { display: grid; gap: 8px; min-width: 0; margin: 0; padding: 12px 16px; border: 1px solid var(--line); border-radius: 12px; }
.asked legend { padding: 0 6px; font-weight: 700; }
.asked p { margin: 0; font-size: 14px; color: var(--ink-3); }
.choice {
  width: 100%; max-width: 220px; min-height: 44px; margin-top: 6px; padding: 6px 10px; border: 1px solid var(--line);
  border-radius: 10px; background: var(--surface); color: var(--ink); font: inherit; font-size: 16px;
}
.choice:focus-visible { outline: 3px solid var(--brand-strong); outline-offset: 2px; }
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
