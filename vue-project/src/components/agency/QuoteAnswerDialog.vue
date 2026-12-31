<template>
  <BaseModal :open="!!quote" :title="t('agencyQuotes.answerOf', { name: quote?.vendorName })" @close="$emit('close')">
    <form id="quote-answer" class="form" novalidate @submit.prevent="save">
      <label class="wide"><span>{{ t('agencyQuotes.answer') }}</span>
        <select id="answer-kind" v-model="form.answer" class="input"><option value="OFFERED">{{ t('agencyQuotes.state.OFFERED') }}</option><option value="DECLINED">{{ t('agencyQuotes.state.DECLINED') }}</option><option v-if="quote?.answer" value="">{{ t('agencyQuotes.state.WAITING') }}</option></select>
      </label>
      <template v-if="form.answer === 'OFFERED'">
        <label><span>{{ t('vendorPrices.price') }} *</span><input id="answer-price" v-model="form.price" class="input" type="number" min="0" step="0.01" inputmode="decimal" /></label>
        <label><span>{{ t('vendorPrices.currency') }}</span><select v-model="form.currency" class="input"><option>MKD</option><option>EUR</option></select></label>
        <label class="wide"><span>{{ t('agencyQuotes.includes') }}</span><textarea id="answer-includes" v-model.trim="form.includes" class="input" rows="3" maxlength="2000"></textarea></label>
        <label><span>{{ t('vendorPrices.until') }}</span><DateInput v-model="form.validUntil" input-class="input" /></label>
      </template>
      <label class="wide"><span>{{ t('agencyQuotes.note') }}</span><textarea v-model.trim="form.note" class="input" rows="2" maxlength="2000"></textarea></label>
      <p v-if="problem" class="err wide" role="alert">{{ problem }}</p>
    </form>
    <template #footer>
      <ButtonMain variant="outline" type="button" @click="$emit('close')">{{ t('common.cancel') }}</ButtonMain>
      <ButtonMain variant="main" type="submit" form="quote-answer" :loading="busy">{{ t('common.save') }}</ButtonMain>
    </template>
  </BaseModal>
</template>

<script setup>
/** What a vendor answered by phone or mail, written down by the agency (AG-85). */
import { reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import ButtonMain from '@/components/generic/ButtonMain.vue'
import DateInput from '@/components/generic/DateInput.vue'
import { agencyVendorsService } from '@/services/agencyVendors.service'
import { getErrorMessage } from '@/services/apiError'

const props = defineProps({ eventId: { type: String, required: true }, requestId: { type: String, default: '' }, quote: { type: Object, default: null } })
const emit = defineEmits(['close', 'saved'])
const { t } = useI18n()

const form = reactive({ answer: 'OFFERED', price: '', currency: 'MKD', includes: '', validUntil: '', note: '' })
const busy = ref(false)
const problem = ref('')

watch(() => props.quote, (quote) => {
  if (!quote) return
  Object.assign(form, { answer: quote.answer || 'OFFERED', price: quote.price ?? '', currency: quote.currency || 'MKD',
    includes: quote.includes || '', validUntil: quote.validUntil || '', note: quote.note || '' })
  problem.value = ''
}, { immediate: true })

async function save() {
  if (busy.value) return
  const offered = form.answer === 'OFFERED'
  problem.value = offered && (form.price === '' || Number(form.price) < 0) ? t('agencyQuotes.needPrice') : ''
  if (problem.value) return
  busy.value = true
  try {
    emit('saved', await agencyVendorsService.answerQuote(props.eventId, props.requestId, props.quote.id,
      { ...form, answer: form.answer || null, price: offered ? Number(form.price) : null, validUntil: form.validUntil || null }))
  } catch (failure) {
    problem.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped src="../dashboard/budget/budget-form.css"></style>
