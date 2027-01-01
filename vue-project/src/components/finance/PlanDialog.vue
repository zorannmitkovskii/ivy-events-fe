<template>
  <BaseModal :open="open" :title="t('finance.plan.title')" @close="$emit('close')">
    <form id="plan-form" class="plan" novalidate data-testid="plan-form" @submit.prevent="submit">
      <p>{{ t('finance.plan.must', { total: money(total, currency) }) }}</p>
      <fieldset v-for="(line, index) in lines" :key="line.key" :class="{ off: line.cancelled }" data-testid="plan-line">
        <legend>{{ t('finance.plan.line', { n: index + 1 }) }}<span v-if="line.cancelled"> · {{ t('finance.states.CANCELLED') }}</span></legend>
        <label class="name"><span>{{ t('finance.plan.label') }} *</span><input v-model="line.label" class="input" type="text" maxlength="120" :disabled="line.cancelled" /></label>
        <label><span>{{ t('finance.plan.due') }} *</span><input v-model="line.dueDate" class="input" type="date" :disabled="line.cancelled || locked(line)" /></label>
        <label><span>{{ t('finance.amount') }} ({{ currency }}) *</span><input v-model="line.amount" class="input" type="number" :min="(!removable && line.paid) || 0.01" step="0.01" inputmode="decimal" :disabled="line.cancelled || locked(line)" data-testid="plan-amount" /></label>
        <p v-if="line.paid > 0 && !removable" class="quiet">{{ t('finance.plan.paid', { amount: money(line.paid, currency) }) }}</p>
        <p v-else class="acts">
          <button v-if="line.id && !removable" type="button" class="btn btn-ghost btn-sm" @click="line.cancelled = !line.cancelled">{{ t(line.cancelled ? 'finance.plan.back' : 'finance.plan.cancel') }}</button>
          <button v-else type="button" class="btn btn-ghost btn-sm" @click="lines.splice(index, 1)">{{ t('common.remove') }}</button>
        </p>
      </fieldset>
      <button v-if="lines.length < 24" type="button" class="btn btn-ghost btn-sm" data-testid="plan-add" @click="add">{{ t('finance.plan.add') }}</button>
      <p role="status" :class="{ err: rest !== 0 }" data-testid="plan-rest">{{ rest === 0 ? t('finance.plan.fits') : t(rest > 0 ? 'finance.plan.missing' : 'finance.plan.over', { amount: money(Math.abs(rest), currency) }) }}</p>
      <p v-if="problem || failure" class="err" role="alert">{{ problem || failure }}</p>
    </form>
    <template #footer>
      <ButtonMain variant="outline" type="button" @click="$emit('close')">{{ t('common.cancel') }}</ButtonMain>
      <ButtonMain variant="main" type="submit" form="plan-form" :loading="saving" data-testid="plan-save">{{ t('common.save') }}</ButtonMain>
    </template>
  </BaseModal>
</template>

<script setup>
/** The instalments at once: what is paid stays, and together they are the accepted price (AG-93). */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import ButtonMain from '@/components/generic/ButtonMain.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { sumOf, useFinance } from '@/composables/useFinance'

const props = defineProps({
  open: { type: Boolean, default: false },
  instalments: { type: Array, required: true },
  total: { type: Number, default: 0 },
  currency: { type: String, default: 'MKD' },
  /** A vendor's plan: what came is put on whatever the plan is, so any line may go. */
  removable: { type: Boolean, default: false },
  failure: { type: String, default: '' },
  saving: { type: Boolean, default: false },
})
const emit = defineEmits(['close', 'save'])
const { t } = useI18n()
const { money } = useFinance()

const lines = ref([])
const problem = ref('')
const locked = (line) => line.settled && !props.removable
const rest = computed(() => sumOf([props.total, -sumOf(lines.value.filter((one) => !one.cancelled).map((one) => one.amount))]))

const blank = (label, amount) => ({ key: crypto.randomUUID(), id: null, label, dueDate: '', amount, reference: null, cancelled: false, paid: 0, settled: false })
watch(() => props.open, (open) => {
  if (!open) return
  problem.value = ''
  lines.value = props.instalments.map((one) => ({ key: one.id, id: one.id, label: one.label, dueDate: one.dueDate, amount: one.amount, reference: one.reference,
    cancelled: one.state === 'CANCELLED', paid: one.paid, settled: one.paid > 0 && one.left === 0 }))
  if (!lines.value.length) add()
}, { immediate: true })

/** A new one takes what is still missing. */
function add() {
  lines.value.push(blank(t(lines.value.length ? 'finance.plan.next' : 'finance.plan.first', { n: lines.value.length + 1 }), rest.value > 0 ? rest.value : ''))
}

function submit() {
  problem.value = lines.value.some((one) => !one.label.trim() || !one.dueDate || !(Number(one.amount) > 0)) ? t('finance.plan.incomplete')
    : rest.value !== 0 ? t('finance.refused.plan.sum') : ''
  if (problem.value) return
  emit('save', lines.value.map(({ id, label, dueDate, amount, reference, cancelled }) => ({ id, label: label.trim(), dueDate, amount: Number(amount), reference, cancelled })))
}
</script>

<style scoped src="../dashboard/budget/budget-form.css"></style>
<style scoped>
.plan { display: grid; gap: 14px; justify-items: start; }
.plan p { margin: 0; }
fieldset { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; width: 100%; min-width: 0; margin: 0; padding: 14px; border: 1px solid var(--line); border-radius: 12px; }
fieldset label { display: grid; gap: 6px; font-size: 14px; font-weight: 600; }
legend { padding: 0 6px; font-weight: 600; }
.name, fieldset p { grid-column: 1 / -1; }
.off { background: var(--mist-2); }
.quiet { color: var(--ink-3); font-size: 14px; }
@media (max-width: 600px) { fieldset { grid-template-columns: minmax(0, 1fr); } }
</style>
