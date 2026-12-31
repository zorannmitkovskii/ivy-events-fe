<template>
  <!-- Only for columns whose header says nothing the import knows. -->
  <fieldset v-if="open.length" class="columns" :disabled="disabled" data-testid="import-columns">
    <legend>{{ t(`${texts}.title`) }}</legend>
    <p :class="{ missing: hasName === false }" :role="hasName === false ? 'alert' : undefined">
      {{ hasName === false ? t(`${texts}.needName`) : t(`${texts}.body`) }}
    </p>
    <label v-for="column in open" :key="column.index" class="column">
      <span class="header">
        <b>{{ column.header }}</b>
        <span v-if="column.sample" class="sample">{{ t(`${texts}.sample`, { value: column.sample }) }}</span>
      </span>
      <select
        :value="chosen[column.index] ?? ''"
        :data-testid="`import-column-${column.index}`"
        @change="$emit('choose', column.index, $event.target.value)"
      >
        <option value="">{{ t(`${texts}.skip`) }}</option>
        <option v-for="field in free(column)" :key="field" :value="field">{{ t(`${texts}.fields.${field}`) }}</option>
      </select>
    </label>
  </fieldset>
</template>

<script setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

const GUEST_FIELDS = [
  "NAME", "LAST_NAME", "PHONE", "EMAIL", "HOUSEHOLD", "COMPANIONS", "TABLE", "REPLY", "CHILD", "DIETARY", "NOTES",
];

const props = defineProps({
  /** The file's columns as the server read them: {index, header, field, sample}. */
  columns: { type: Array, default: () => [] },
  /** What was chosen here, by index. */
  chosen: { type: Object, default: () => ({}) },
  hasName: { type: Boolean, default: true },
  disabled: { type: Boolean, default: false },
  /** What a column can be, in the import that asks; a guest's when it does not say. */
  fields: { type: Array, default: null },
  /** Where its words are. */
  texts: { type: String, default: "guestImport.columns" },
});
defineEmits(["choose"]);

const { t } = useI18n();

const open = computed(() => (props.columns ?? []).filter((column) => !column.field || props.chosen[column.index]));

/** One field, one column. */
function free(column) {
  const taken = new Set(props.columns.filter((other) => other.index !== column.index).map((other) => other.field));
  return (props.fields ?? GUEST_FIELDS).filter((field) => !taken.has(field));
}
</script>

<style scoped>
.columns { display: grid; gap: 10px; min-width: 0; margin: 0; padding: 14px 16px; border: 1px solid var(--line); border-radius: 12px; }
.columns legend { padding: 0 6px; font-weight: 700; }
.columns p { margin: 0; font-size: 14px; color: var(--ink-3); }
.columns .missing { font-weight: 600; color: var(--error); }
.column { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 220px); gap: 6px 14px; align-items: center; }
.header { display: grid; overflow-wrap: anywhere; }
.sample { font-size: 13px; color: var(--ink-3); }
.column select {
  width: 100%; min-height: 44px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 10px;
  background: var(--surface); color: var(--ink); font: inherit; font-size: 16px;
}
.column select:focus-visible { outline: 3px solid var(--brand-strong); outline-offset: 2px; }
@media (max-width: 520px) { .column { grid-template-columns: minmax(0, 1fr); } }
</style>
