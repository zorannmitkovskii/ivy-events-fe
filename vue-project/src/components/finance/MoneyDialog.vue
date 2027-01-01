<template>
  <BaseModal :open="open" :title="title" @close="$emit('close')">
    <form id="money-form" class="form" novalidate data-testid="money-form" @submit.prevent="submit">
      <p v-if="note" class="wide">{{ note }}</p>
      <label><span>{{ t('finance.amount') }}<template v-if="currencies.length < 2"> ({{ form.currency }})</template> *</span>
        <input v-model="form.amount" class="input" type="number" min="0.01" step="0.01" inputmode="decimal" data-testid="money-amount" @input="spread" /></label>
      <label v-if="currencies.length > 1"><span>{{ t('finance.currency') }}</span>
        <select v-model="form.currency" class="input" @change="spread"><option v-for="one in currencies" :key="one" :value="one">{{ one }}</option></select></label>
      <label><span>{{ t('finance.date') }} *</span><DateInput v-model="form.on" input-class="input" /></label>
      <label><span>{{ t('finance.method') }}</span>
        <select v-model="form.method" class="input"><option v-for="one in METHODS" :key="one" :value="one">{{ t(`finance.methods.${one}`) }}</option></select></label>
      <label><span>{{ t('finance.reference') }}</span><input v-model.trim="form.reference" class="input" type="text" maxlength="120" data-testid="money-reference" /></label>
      <label v-if="needsReason" class="wide"><span>{{ t('finance.reason') }} *</span><input v-model.trim="form.reason" class="input" type="text" maxlength="300" data-testid="money-reason" /></label>

      <fieldset v-if="open_.length" class="wide parts">
        <legend>{{ partsTitle }}</legend>
        <label v-for="one in open_" :key="one.id"><span>{{ one.label }}<small>{{ t('finance.stillOpen', { amount: money(one.left, form.currency) }) }}</small></span>
          <input v-model="form.parts[one.id]" class="input" type="number" min="0" step="0.01" inputmode="decimal" data-testid="money-part" @input="touched = true" /></label>
        <p v-if="rest" class="rest">{{ t(rest > 0 ? 'finance.notSpread' : 'finance.tooMuch', { amount: money(Math.abs(rest), form.currency) }) }}</p>
      </fieldset>
      <label v-if="repeated" class="wide tick"><input v-model="form.confirmed" type="checkbox" data-testid="money-confirmed" />{{ t('finance.anotherPayment') }}</label>
      <p v-if="problem || failure" class="err wide" role="alert">{{ problem || failure }}</p>
    </form>
    <template #footer>
      <ButtonMain variant="outline" type="button" @click="$emit('close')">{{ t('common.cancel') }}</ButtonMain>
      <ButtonMain variant="main" type="submit" form="money-form" :loading="saving" data-testid="money-save">{{ t('common.save') }}</ButtonMain>
    </template>
  </BaseModal>
</template>

<script setup>
/** Money that came, went back or was paid out, put on what it is for (AG-94, AG-95, VD-57, VD-58). It records; nothing is transferred. */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import ButtonMain from '@/components/generic/ButtonMain.vue'
import DateInput from '@/components/generic/DateInput.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { sumOf, useFinance } from '@/composables/useFinance'
import { todayISO } from '@/utils/date.js'

const METHODS = ['BANK', 'CASH', 'CARD', 'OTHER']
const props = defineProps({
  open: { type: Boolean, default: false },
  title: { type: String, default: '' },
  note: { type: String, default: '' },
  amount: { type: Number, default: null },
  currencies: { type: Array, required: true },
  /** {id, label, left, currency}: what it can be put on. */
  targets: { type: Array, default: () => [] },
  partsTitle: { type: String, default: '' },
  /** All of it must be put on something. */
  whole: { type: Boolean, default: false },
  needsReason: { type: Boolean, default: false },
  repeated: { type: Boolean, default: false },
  failure: { type: String, default: '' },
  saving: { type: Boolean, default: false },
})
const emit = defineEmits(['close', 'save'])
const { t } = useI18n()
const { money } = useFinance()

const form = reactive({ id: '', amount: '', currency: '', on: '', method: 'BANK', reference: '', reason: '', parts: {}, confirmed: false })
const problem = ref('')
const touched = ref(false)
const open_ = computed(() => props.targets.filter((one) => one.left > 0 && one.currency === form.currency))
const rest = computed(() => sumOf([form.amount, -sumOf(open_.value.map((one) => form.parts[one.id]))]))

watch(() => props.open, (open) => {
  if (!open) return
  problem.value = ''
  touched.value = false
  // One id for the whole dialog: a second click, or a retry after a lost answer, is the same payment.
  Object.assign(form, { id: crypto.randomUUID(), amount: props.amount ?? '', currency: props.currencies[0], on: todayISO(), method: 'BANK', reference: '', reason: '', parts: {}, confirmed: false })
  spread()
}, { immediate: true })

/** The oldest first, until somebody writes the parts themselves. */
function spread() {
  if (touched.value) return
  let left = Number(form.amount) || 0
  form.parts = Object.fromEntries(open_.value.map((one) => {
    const part = Math.min(left, one.left)
    left = sumOf([left, -part])
    return [one.id, part || '']
  }))
}

function submit() {
  const amount = Number(form.amount)
  const over = open_.value.find((one) => Number(form.parts[one.id]) > one.left)
  problem.value = !(amount > 0) ? t('finance.needsAmount')
    : !form.on ? t('finance.needsDate')
      : props.needsReason && !form.reason ? t('finance.needsReason')
        : over ? t('finance.over', { name: over.label, amount: money(over.left, over.currency) })
          : rest.value < 0 || (props.whole && rest.value !== 0) ? t('finance.mustSpread') : ''
  if (problem.value) return
  emit('save', {
    id: form.id, amount, currency: form.currency, on: form.on, method: form.method, reference: form.reference || null, reason: form.reason || null, confirmed: form.confirmed,
    parts: open_.value.map((one) => ({ id: one.id, amount: Number(form.parts[one.id]) || 0 })).filter((one) => one.amount > 0),
  })
}
</script>

<style scoped src="../dashboard/budget/budget-form.css"></style>
<style scoped>
.parts { display: grid; gap: 12px; margin: 0; padding: 14px; border: 1px solid var(--line); border-radius: 12px; }
.parts legend { padding: 0 6px; font-weight: 600; }
.parts small { display: block; color: var(--ink-3); }
.rest { color: var(--ink-2); font-size: 14px; }
.form .tick { display: flex; align-items: center; gap: 10px; min-height: 44px; }
</style>
