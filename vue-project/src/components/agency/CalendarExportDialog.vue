<template>
  <BaseModal :open="modelValue" :title="t('agencyCalendar.export.title')" @close="emit('update:modelValue', false)">
    <form class="form" data-testid="calendar-export" @submit.prevent="download">
      <p class="wide">{{ t('agencyCalendar.export.explain') }}</p>
      <label for="ics-from">{{ t('agencyCalendar.export.from') }}<DateInput v-model="from" input-id="ics-from" input-class="input" /></label>
      <label for="ics-to">{{ t('agencyCalendar.export.to') }}<DateInput v-model="to" input-id="ics-to" input-class="input" /></label>
      <p v-if="error || !valid" class="err wide" role="alert">{{ error || t('agencyCalendar.export.period') }}</p>
      <div class="wide">
        <button type="submit" class="btn btn-sm btn-primary" :disabled="!valid || busy" data-testid="calendar-export-go">{{ t('agencyCalendar.export.download') }}</button>
      </div>
    </form>
  </BaseModal>
</template>

<script setup>
/** A period of the agency's calendar for another calendar, with the page's filters (AG-61). */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import DateInput from '@/components/generic/DateInput.vue'
import { agencyWorkspaceService } from '@/services/agencyWorkspace.service'
import { getErrorMessage } from '@/services/apiError'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  /** The period on the screen, first and last day. */
  period: { type: Object, required: true },
  filters: { type: Object, required: true },
})
const emit = defineEmits(['update:modelValue'])
const { t } = useI18n()

const from = ref('')
const to = ref('')
const busy = ref(false)
const error = ref('')
const valid = computed(() => Boolean(from.value && to.value && from.value <= to.value))

watch(() => props.modelValue, (open) => {
  if (!open) return
  from.value = props.period.from
  to.value = props.period.to
  error.value = ''
}, { immediate: true })

async function download() {
  busy.value = true
  error.value = ''
  try {
    const file = await agencyWorkspaceService.exportCalendar({ from: from.value, to: to.value }, props.filters)
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = `ivy-calendar-${from.value}_${to.value}.ics`
    link.click()
    URL.revokeObjectURL(url)
    emit('update:modelValue', false)
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped src="../dashboard/budget/budget-form.css"></style>
