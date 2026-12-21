<template>
  <tr class="household-row" data-testid="household-row">
    <th scope="rowgroup" colspan="5">
      <button type="button" class="toggle" :aria-expanded="open" :disabled="locked" @click="$emit('toggle')">
        <span class="arrow" :class="{ open }" aria-hidden="true">›</span>
        <span class="name">{{ household.name }}</span>
        <span class="coming">{{ t("households.coming", { n: household.coming, total: household.seats }) }}</span>
      </button>
    </th>
    <td>
      <div class="actions">
        <button type="button" class="action" @click="$emit('edit', household.primary)">{{ t("guests.edit") }}</button>
        <button type="button" class="action danger" data-testid="household-delete" @click="$emit('remove', household)">
          {{ t("guests.remove") }}
        </button>
      </div>
    </td>
  </tr>
</template>

<script setup>
import { useI18n } from "vue-i18n";

const { t } = useI18n();
defineProps({
  household: { type: Object, required: true },
  open: { type: Boolean, default: true },
  /** A filtered list shows who matched, so it stays open. */
  locked: { type: Boolean, default: false },
});
defineEmits(["toggle", "edit", "remove"]);
</script>

<style scoped>
.household-row { background: var(--dash-sage-ghost); }
.household-row th { text-align: left; font-weight: 400; text-transform: none; letter-spacing: normal; }
.toggle { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; min-height: 32px; border: 0; background: none; padding: 0; cursor: pointer; color: var(--dash-ink); }
.toggle:disabled { cursor: default; }
.arrow { font-size: 20px; line-height: 1; transition: transform 0.15s ease; }
.arrow.open { transform: rotate(90deg); }
.name { font-size: 14px; font-weight: 700; text-align: left; }
.coming { font-size: 12.5px; color: var(--dash-muted); }
.actions { display: flex; gap: 12px; }
.action { border: 0; background: none; padding: 0; font-size: 12.5px; font-weight: 500; cursor: pointer; color: var(--dash-sage); }
.danger { color: var(--dash-blush); }
</style>
