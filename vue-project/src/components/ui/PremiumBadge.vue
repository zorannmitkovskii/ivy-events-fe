<template>
  <span class="premium-badge" data-testid="premium-badge">{{ t('designs.fromPro') }}</span>
</template>

<script setup>
import { useI18n } from 'vue-i18n';

/** On a design sold with the two higher packages: Pro is enough for it. */
const { t } = useI18n();
</script>

<style scoped>
.premium-badge {
  display: inline-block;
  flex-shrink: 0;
  padding: 3px 9px;
  border: 1px solid #c9a65b;
  border-radius: 999px;
  background: #fbf3df;
  color: #6b4e12;
  font: 600 11.5px/1.3 system-ui, sans-serif;
  letter-spacing: 0.02em;
  white-space: nowrap;
}
</style>
