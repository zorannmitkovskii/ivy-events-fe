<template>
  <div class="transfer" data-testid="bank-result">
    <h4>{{ t('vendorPlan.bankTitle') }}</h4>
    <p>{{ t(textKey, { amount, reference: transfer.reference }) }}</p>
    <dl v-if="transfer.bank">
      <template v-if="transfer.bank.payee"><dt>{{ t('vendorPlan.payee') }}</dt><dd>{{ transfer.bank.payee }}</dd></template>
      <template v-if="transfer.bank.bankName"><dt>{{ t('vendorPlan.bankName') }}</dt><dd>{{ transfer.bank.bankName }}</dd></template>
      <template v-if="transfer.bank.account"><dt>{{ t('vendorPlan.account') }}</dt><dd>{{ transfer.bank.account }}</dd></template>
      <dt>{{ t('vendorPlan.reference') }}</dt><dd><b>{{ transfer.reference }}</b></dd>
    </dl>
  </div>
</template>

<script setup>
/** Where to send a bank transfer, after it was chosen: for the plan and for being featured. */
import { useI18n } from 'vue-i18n'

defineProps({
  transfer: { type: Object, required: true },
  amount: { type: String, required: true },
  textKey: { type: String, default: 'vendorPlan.bankText' },
})
const { t } = useI18n()
</script>

<style scoped>
.transfer { margin-top: 14px; padding: 14px; border-radius: 10px; background: var(--mist-2); overflow-wrap: anywhere; }
.transfer dl { display: grid; grid-template-columns: auto 1fr; gap: 4px 12px; margin: 8px 0 0; }
.transfer dt { color: var(--muted, #6b7280); }
.transfer dd { margin: 0; }

@media (max-width: 480px) {
  .transfer dl { grid-template-columns: 1fr; gap: 0; }
  .transfer dd { margin-bottom: 8px; }
}
</style>
