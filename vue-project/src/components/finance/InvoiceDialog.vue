<template>
  <BaseModal :open="open" :title="t('finance.papers.add')" @close="$emit('close')">
    <form id="invoice-form" class="form" novalidate data-testid="invoice-form" @submit.prevent="submit">
      <p class="wide">{{ t('finance.papers.means') }}</p>
      <label><span>{{ t('finance.papers.kind') }}</span>
        <select v-model="form.kind" class="input" data-testid="invoice-kind"><option v-for="one in kinds" :key="one" :value="one">{{ t(`finance.papers.kinds.${one}`) }}</option></select></label>
      <label v-if="form.kind === 'CORRECTION'"><span>{{ t('finance.papers.corrects') }} *</span>
        <select v-model="form.corrects" class="input" data-testid="invoice-corrects"><option v-for="one in invoices" :key="one.id" :value="one.id">{{ one.number }} · {{ one.issuer }}</option></select></label>
      <label :class="{ wide: form.kind !== 'CORRECTION' }"><span>{{ t('finance.papers.number') }} *</span><input v-model="form.number" class="input" type="text" maxlength="60" data-testid="invoice-number" /></label>
      <label><span>{{ t('finance.papers.issuer') }} *</span><input v-model="form.issuer" class="input" type="text" maxlength="200" data-testid="invoice-issuer" /></label>
      <label v-if="clients.length"><span>{{ t('finance.papers.buyer') }} *</span>
        <select v-model="form.clientId" class="input" data-testid="invoice-client"><option v-for="one in clients" :key="one.id" :value="one.id">{{ one.name }}</option></select></label>
      <label v-else><span>{{ t('finance.papers.buyer') }} *</span><input v-model="form.buyer" class="input" type="text" maxlength="200" data-testid="invoice-buyer" /></label>
      <label><span>{{ t('finance.amount') }} *<small v-if="form.kind === 'CORRECTION'"> {{ t('finance.papers.minus') }}</small></span>
        <input v-model="form.amount" class="input" type="number" step="0.01" data-testid="invoice-amount" /></label>
      <label><span>{{ t('finance.currency') }}</span><select v-model="form.currency" class="input"><option v-for="one in ['MKD', 'EUR']" :key="one" :value="one">{{ one }}</option></select></label>
      <label><span>{{ t('finance.papers.issued') }} *</span><DateInput v-model="form.issuedOn" input-class="input" /></label>
      <label><span>{{ t('finance.papers.due') }}</span><DateInput v-model="form.dueOn" input-class="input" /></label>
      <label class="wide"><span>{{ t('finance.papers.file') }} *</span><input type="file" accept="application/pdf,.pdf" class="input" data-testid="invoice-file" @change="file = $event.target.files[0] ?? null" /></label>
      <p v-if="problem || failure" class="err wide" role="alert">{{ problem || failure }}</p>
    </form>
    <template #footer>
      <ButtonMain variant="outline" type="button" @click="$emit('close')">{{ t('common.cancel') }}</ButtonMain>
      <ButtonMain variant="main" type="submit" form="invoice-form" :loading="saving" data-testid="invoice-save">{{ t('common.save') }}</ButtonMain>
    </template>
  </BaseModal>
</template>

<script setup>
/** An invoice made in the issuer's own programme, kept with the work it is for. It pays nothing and sends nothing (AG-97, VD-59). */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import ButtonMain from '@/components/generic/ButtonMain.vue'
import DateInput from '@/components/generic/DateInput.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { todayISO } from '@/utils/date.js'

const MAX_BYTES = 15 * 1024 * 1024
const props = defineProps({
  open: { type: Boolean, default: false },
  documents: { type: Array, required: true },
  /** Whom it can be issued to; without any the name is written. */
  clients: { type: Array, default: () => [] },
  issuer: { type: String, default: '' },
  buyer: { type: String, default: '' },
  currency: { type: String, default: 'MKD' },
  failure: { type: String, default: '' },
  saving: { type: Boolean, default: false },
})
const emit = defineEmits(['close', 'save'])
const { t } = useI18n()

const form = reactive({ kind: 'INVOICE', corrects: null, number: '', issuer: '', clientId: '', buyer: '', amount: '', currency: 'MKD', issuedOn: '', dueOn: '' })
const file = ref(null)
const problem = ref('')
const invoices = computed(() => props.documents.filter((one) => one.kind === 'INVOICE'))
const kinds = computed(() => (invoices.value.length ? ['INVOICE', 'CORRECTION', 'OTHER'] : ['INVOICE', 'OTHER']))

watch(() => props.open, (open) => {
  if (!open) return
  problem.value = ''
  file.value = null
  Object.assign(form, { kind: 'INVOICE', corrects: invoices.value[0]?.id ?? null, number: '', issuer: props.documents[0]?.issuer ?? props.issuer, clientId: props.clients[0]?.id ?? '', buyer: props.buyer,
    amount: '', currency: props.currency, issuedOn: todayISO(), dueOn: '' })
}, { immediate: true })

function submit() {
  const correction = form.kind === 'CORRECTION'
  const named = form.number.trim() && form.issuer.trim() && (props.clients.length ? form.clientId : form.buyer.trim()) && form.issuedOn && file.value
  problem.value = !named || (correction && !form.corrects) ? t('finance.papers.incomplete')
    : !Number(form.amount) || (Number(form.amount) < 0 && !correction) ? t('finance.needsAmount')
      : file.value.size > MAX_BYTES ? t('eventPapers.tooLarge') : ''
  if (problem.value) return
  const { clientId, buyer, corrects, ...rest } = form
  emit('save', { ...rest, number: form.number.trim(), issuer: form.issuer.trim(), corrects: correction ? corrects : null, ...(props.clients.length ? { clientId } : { buyer: buyer.trim() }) }, file.value)
}
</script>

<style scoped src="../dashboard/budget/budget-form.css"></style>
