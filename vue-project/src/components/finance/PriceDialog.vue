<template>
  <BaseModal :open="open" :title="t('finance.price.new')" @close="$emit('close')">
    <form id="price-form" class="form" novalidate data-testid="price-form" @submit.prevent="submit">
      <label><span>{{ t('finance.price.services') }} *</span><input v-model="form.services" class="input" type="number" min="0" step="0.01" inputmode="decimal" data-testid="price-services" @input="follow" /></label>
      <label><span>{{ t('finance.currency') }}</span>
        <select v-model="form.currency" class="input" :disabled="!!accepted" data-testid="price-currency"><option v-for="one in ['MKD', 'EUR']" :key="one" :value="one">{{ one }}</option></select></label>
      <label><span>{{ t('finance.price.feeKind') }}</span>
        <select v-model="form.feeKind" class="input" data-testid="price-kind" @change="follow"><option v-for="one in ['FIXED', 'PERCENT']" :key="one" :value="one">{{ t(`finance.price.kinds.${one}`) }}</option></select></label>
      <label v-if="form.feeKind === 'FIXED'"><span>{{ t('finance.price.fee') }} *</span><input v-model="form.fee" class="input" type="number" min="0" step="0.01" inputmode="decimal" data-testid="price-fee" /></label>
      <template v-else>
        <label><span>{{ t('finance.price.percent') }} *</span><input v-model="form.percent" class="input" type="number" min="0.01" max="100" step="0.01" inputmode="decimal" data-testid="price-percent" /></label>
        <label class="wide"><span>{{ t('finance.price.base') }} *<small> {{ t('finance.price.baseHint') }}</small></span>
          <input v-model="form.base" class="input" type="number" min="0" step="0.01" inputmode="decimal" data-testid="price-base" @input="ownBase = true" /></label>
      </template>
      <label class="wide"><span>{{ t('finance.note') }}</span><input v-model.trim="form.note" class="input" type="text" maxlength="500" /></label>
      <p class="wide" data-testid="price-total">{{ t('finance.price.sum', { services: money(form.services || 0, form.currency), fee: money(fee, form.currency), total: money(total, form.currency) }) }}</p>
      <p v-if="accepted" class="wide">{{ t('finance.price.change', { n: accepted.version }) }}</p>
      <p v-if="problem || failure" class="err wide" role="alert">{{ problem || failure }}</p>
    </form>
    <template #footer>
      <ButtonMain variant="outline" type="button" @click="$emit('close')">{{ t('common.cancel') }}</ButtonMain>
      <ButtonMain variant="main" type="submit" form="price-form" :loading="saving" data-testid="price-save">{{ t('common.save') }}</ButtonMain>
    </template>
  </BaseModal>
</template>

<script setup>
/** What the client is asked for: the services, and the agency's fee as an amount or a percent of a named amount (AG-92). */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import ButtonMain from '@/components/generic/ButtonMain.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { sumOf, useFinance } from '@/composables/useFinance'

const props = defineProps({
  open: { type: Boolean, default: false },
  /** The newest version, to start from. */
  latest: { type: Object, default: null },
  accepted: { type: Object, default: null },
  failure: { type: String, default: '' },
  saving: { type: Boolean, default: false },
})
const emit = defineEmits(['close', 'save'])
const { t } = useI18n()
const { money } = useFinance()

const form = reactive({ services: '', currency: 'MKD', feeKind: 'FIXED', fee: '', percent: '', base: '', note: '' })
const ownBase = ref(false)
const problem = ref('')
const fee = computed(() => (form.feeKind === 'FIXED' ? Number(form.fee) || 0 : Math.round(Number(form.base) * Number(form.percent)) / 100 || 0))
const total = computed(() => sumOf([form.services, fee.value]))

watch(() => props.open, (open) => {
  if (!open) return
  const from = props.latest
  problem.value = ''
  ownBase.value = from?.feeKind === 'PERCENT' && from.base !== from.services
  Object.assign(form, { services: from?.services ?? '', currency: props.accepted?.currency ?? from?.currency ?? 'MKD', feeKind: from?.feeKind ?? 'FIXED',
    fee: from?.feeKind === 'FIXED' ? from.fee : '', percent: from?.percent ?? '', base: from?.base ?? '', note: '' })
}, { immediate: true })

/** The percent is of the services, unless another amount is written. */
function follow() {
  if (!ownBase.value) form.base = form.services
}

function submit() {
  const percent = form.feeKind === 'PERCENT'
  problem.value = form.services === '' || Number(form.services) < 0 || total.value <= 0 ? t('finance.needsAmount')
    : percent && !(Number(form.percent) > 0 && Number(form.percent) <= 100 && form.base !== '') ? t('finance.price.needsPercent') : ''
  if (problem.value) return
  emit('save', { services: Number(form.services), feeKind: form.feeKind, currency: form.currency, note: form.note || null,
    percent: percent ? Number(form.percent) : null, base: percent ? Number(form.base) : null, fee: percent ? null : Number(form.fee) || 0 })
}
</script>

<style scoped src="../dashboard/budget/budget-form.css"></style>
