<template>
  <section class="invoice-waiting" data-testid="invoice-waiting">
    <BankTransferDetails :transfer="invoice" :amount="planMoney(invoice.amount)" text-key="agencyPlan.eventBankText" />
    <div v-if="asking" class="ask" role="alertdialog" :aria-label="t('agencyPlan.giveUp')">
      <p>{{ t('agencyPlan.giveUpAsk') }}</p>
      <button type="button" class="act danger" :disabled="busy" data-testid="invoice-cancel-yes" @click="$emit('cancel')">{{ t('agencyPlan.giveUp') }}</button>
      <button type="button" class="act" :disabled="busy" @click="asking = false">{{ t('agencyPlan.keep') }}</button>
    </div>
    <button v-else type="button" class="act" data-testid="invoice-cancel" @click="asking = true">{{ t('agencyPlan.giveUp') }}</button>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </section>
</template>

<script setup>
/** The invoice sent for this event's package, until the money comes or the agency gives it up (AG-18). */
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import BankTransferDetails from '@/components/vendor/BankTransferDetails.vue'
import { planMoney } from '@/utils/planMoney'

defineProps({
  invoice: { type: Object, required: true },
  busy: { type: Boolean, default: false },
  error: { type: String, default: '' },
})
defineEmits(['cancel'])
const { t } = useI18n()
const asking = ref(false)
</script>

<style scoped>
.invoice-waiting { display: grid; gap: 10px; justify-items: start; margin-bottom: 20px; }
.invoice-waiting > :first-child { width: 100%; margin-top: 0; }
.ask { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.ask p { flex-basis: 100%; margin: 0; }
.act { min-height: 44px; padding: 0 16px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface, #fff); color: inherit; font: inherit; cursor: pointer; }
.danger { border-color: #b00020; color: #b00020; }
.error { margin: 0; color: #b00020; }
</style>
