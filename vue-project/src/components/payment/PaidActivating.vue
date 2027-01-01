<template>
  <div class="activating" role="status" data-testid="paid-activating">
    <b>{{ t('cpay.activating.text') }}</b>
    <span>{{ t('cpay.activating.note') }}</span>
    <span v-if="reference">{{ t('cpay.activating.reference') }}: <b class="ref">{{ reference }}</b></span>
  </div>
</template>

<script setup>
/** AST-02: the money is in and the service is not on yet. Said where the pay button would be. */
import { useI18n } from 'vue-i18n'

defineProps({ reference: { type: String, default: '' } })
const { t } = useI18n()
</script>

<style scoped>
.activating { display: grid; gap: 4px; padding: 14px 16px; border: 1px solid #b9d8bd; border-radius: 12px; background: #f1f8f2; color: #1f3d24; font-size: 14px; line-height: 1.5; text-align: left; }
.ref { overflow-wrap: anywhere; user-select: all; }
</style>
