<template>
  <BaseModal :open="!!payment" :title="t('adminPayments.refunds.dialogTitle')" @close="$emit('close')">
    <form v-if="payment" id="any-refund" class="bill-form" @submit.prevent="save">
      <p><b>{{ payment.providerOrderRef }}</b> · {{ payment.amount }} {{ payment.currency }}</p>
      <p class="warn">{{ t('corrections.refundWarning') }}</p>
      <label class="bill-field"><span>{{ t('adminPayments.refunds.amount') }}</span><input v-model="form.amount" type="number" min="0.01" step="0.01" :max="payment.amount" required data-testid="any-refund-amount" /></label>
      <label class="bill-field"><span>{{ t('corrections.why') }}</span>
        <select v-model="form.reason" data-testid="any-refund-reason"><option v-for="one in REASONS" :key="one" :value="one">{{ t(`corrections.reasons.${one}`) }}</option></select></label>
      <label class="bill-field"><span>{{ t('corrections.refundReference') }}</span><input v-model="form.providerReference" maxlength="100" required data-testid="any-refund-reference" /></label>
      <label class="bill-field"><span>{{ t('corrections.note') }}</span><input v-model="form.note" maxlength="1000" required data-testid="any-refund-note" /></label>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </form>
    <template #footer>
      <ButtonMain variant="outline" type="button" @click="$emit('close')">{{ t('common.cancel') }}</ButtonMain>
      <ButtonMain variant="main" type="submit" form="any-refund" :disabled="busy" data-testid="any-refund-save">{{ t('adminPayments.refunds.record') }}</ButtonMain>
    </template>
  </BaseModal>
</template>

<script setup>
/** Records a refund of any paid payment (AG-24). No money moves here. */
import { reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import ButtonMain from '@/components/generic/ButtonMain.vue'
import { correctionsService } from '@/services/corrections.service'
import { getErrorMessage } from '@/services/apiError'

const REASONS = ['CUSTOMER', 'DUPLICATE', 'MISTAKE', 'OTHER']
const props = defineProps({ payment: { type: Object, default: null } })
const emit = defineEmits(['close', 'done'])
const { t } = useI18n()
const form = reactive({})
const busy = ref(false)
const error = ref('')

watch(() => props.payment, (payment) => {
  error.value = ''
  Object.assign(form, { amount: payment?.amount ?? '', reason: 'CUSTOMER', providerReference: '', note: '' })
}, { immediate: true })

async function save() {
  busy.value = true
  error.value = ''
  try {
    await correctionsService.refund(props.payment.id, { ...form, amount: Number(form.amount) })
    emit('done', props.payment)
  } catch (e) {
    error.value = getErrorMessage(e)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped src="./billing-panel.css"></style>
