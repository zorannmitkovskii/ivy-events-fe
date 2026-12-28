<template>
  <!-- Back to editing, and the one next thing to do (task 20, 28.12). -->
  <button type="button" class="gp-action" data-testid="preview-back-to-editor" @click="emit('back')">
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
    {{ t('editSection.previewBar.back') }}
  </button>
  <button
    v-if="next === 'check' && canSave"
    type="button"
    class="gp-action"
    data-testid="preview-save"
    :disabled="busy"
    @click="emit('next', 'save')"
  >{{ t('editSection.saveToAccount') }}</button>
  <button
    v-if="next"
    type="button"
    class="gp-action gp-action--main"
    data-testid="preview-next"
    :data-next="next"
    :disabled="busy && next !== 'check'"
    @click="emit('next', next)"
  >{{ t(LABELS[next]) }}</button>
</template>

<script setup>
import { useI18n } from 'vue-i18n';

defineProps({
  // 'check' | 'save' | 'packages' | '' (nothing left to do here)
  next: { type: String, default: '' },
  // Not on the account yet: saving stays possible whatever is left to check.
  canSave: { type: Boolean, default: false },
  busy: { type: Boolean, default: false },
});
const emit = defineEmits(['back', 'next']);
const { t } = useI18n();

const LABELS = {
  check: 'editSection.previewBar.check',
  save: 'editSection.saveToAccount',
  packages: 'editSection.previewBar.packages',
};
</script>

<style scoped>
.gp-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 44px;
  padding: 8px 14px;
  border: 1px solid rgba(16, 24, 40, 0.2);
  border-radius: 10px;
  background: #fff;
  color: var(--ink, #101828);
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.2;
  cursor: pointer;
}
.gp-action svg { flex-shrink: 0; }
.gp-action--main {
  background: var(--brand-main, #334338);
  border-color: var(--brand-main, #334338);
  color: #fff;
}
.gp-action:disabled { opacity: 0.6; cursor: default; }
.gp-action:focus-visible {
  outline: 3px solid var(--brand-gold, #c4956a);
  outline-offset: 2px;
}
</style>
