<template>
  <div class="radius-chips" role="group" :aria-label="t('editSection.borderRadius')" data-testid="radius-picker">
    <button
      v-for="r in RADIUS_OPTIONS"
      :key="r"
      type="button"
      class="radius-chip"
      :class="{ 'radius-chip--active': current === r }"
      :aria-pressed="current === r ? 'true' : 'false'"
      :aria-label="t('editSection.a11y.radius', { value: r })"
      @click="emit('select', r)"
    >
      <span class="radius-preview" :style="{ borderRadius: r }" aria-hidden="true"></span>
      <span v-if="current === r" class="radius-check" aria-hidden="true">✓</span>
    </button>
  </div>
</template>

<script setup>
import { useI18n } from 'vue-i18n';

/** The corners of the reply form's fields and buttons: how it looks, so among the looks. */
defineProps({ current: { type: String, default: '8px' } });
const emit = defineEmits(['select']);
const { t } = useI18n();

const RADIUS_OPTIONS = ['4px', '8px', '12px', '24px'];
</script>

<style scoped>
.radius-chips { display: flex; gap: 8px; }
.radius-chip {
  position: relative;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 2px solid var(--line);
  border-radius: 8px;
  background: #fff;
  cursor: pointer;
}
.radius-chip:hover { border-color: var(--ink-4); }
.radius-chip:focus-visible { outline: 3px solid var(--moss, #5e7f58); outline-offset: 2px; }
.radius-chip--active { border-color: var(--ink); background: var(--sunken); }
.radius-preview { width: 22px; height: 22px; border: 2px solid var(--ink-4); background: var(--sunken); }
.radius-chip--active .radius-preview { border-color: var(--ink-2); background: var(--line); }
.radius-check {
  position: absolute;
  top: -6px;
  right: -6px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--ink, #1f2937);
  color: #fff;
  font-size: 10px;
  line-height: 16px;
  text-align: center;
}
</style>
