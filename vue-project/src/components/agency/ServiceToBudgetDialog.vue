<template>
  <BaseModal :open="!!service" :title="t('serviceBudget.title')" @close="$emit('close')">
    <form id="service-budget" class="form" novalidate @submit.prevent="save">
      <p class="wide">{{ service?.vendorName }} · {{ service?.service }}: <b>{{ money(service?.amount) }}</b></p>
      <template v-if="!service?.budget">
        <label><span>{{ t('serviceBudget.advance') }} ({{ service?.currency }})</span><input id="budget-advance" v-model="form.advance" class="input" type="number" min="0" step="0.01" inputmode="decimal" /></label>
        <label><span>{{ t('budget.paidOn') }}</span><DateInput v-model="form.advanceOn" input-id="budget-advance-on" input-class="input" /></label>
      </template>
      <label class="wide"><span>{{ t('serviceBudget.due') }}</span><DateInput v-model="form.dueDate" input-id="budget-due" input-class="input" /></label>
      <p class="wide">{{ t('serviceBudget.left') }}: <b data-testid="budget-left">{{ money(left) }}</b></p>
      <p v-if="problem" class="err wide" role="alert">{{ problem }}</p>
    </form>
    <template #footer>
      <ButtonMain variant="outline" type="button" @click="$emit('close')">{{ t('common.cancel') }}</ButtonMain>
      <ButtonMain variant="main" type="submit" form="service-budget" :loading="busy">{{ t('common.save') }}</ButtonMain>
    </template>
  </BaseModal>
</template>

<script setup>
/** A confirmed service as one item of the event's budget, with what was already given for it (AG-87). */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import ButtonMain from '@/components/generic/ButtonMain.vue'
import DateInput from '@/components/generic/DateInput.vue'
import { agencyVendorsService } from '@/services/agencyVendors.service'
import { getErrorMessage } from '@/services/apiError'
import { formatMoney } from '@/utils/agencyFormat'
import { todayISO } from '@/utils/date.js'

const props = defineProps({ eventId: { type: String, required: true }, service: { type: Object, default: null } })
const emit = defineEmits(['close', 'saved'])
const { t, locale } = useI18n()

const form = reactive({ advance: '', advanceOn: '', dueDate: '' })
const busy = ref(false)
const problem = ref('')
const money = (value) => formatMoney(value, props.service?.currency, locale.value)
const left = computed(() => (props.service?.amount || 0) - (props.service?.budget ? props.service.budget.paid : Number(form.advance) || 0))

watch(() => props.service, (service) => {
  if (service) Object.assign(form, { advance: '', advanceOn: todayISO(), dueDate: service.budget?.dueDate || '' })
  problem.value = ''
}, { immediate: true })

async function save() {
  if (busy.value) return
  const advance = Number(form.advance) || 0
  problem.value = advance < 0 || left.value < 0 ? t('serviceBudget.tooMuch') : ''
  if (problem.value) return
  busy.value = true
  try {
    emit('saved', await agencyVendorsService.toBudget(props.eventId, props.service.id,
      { advance: advance || null, advanceOn: advance ? form.advanceOn || null : null, dueDate: form.dueDate || null }))
  } catch (failure) {
    problem.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped src="../dashboard/budget/budget-form.css"></style>
