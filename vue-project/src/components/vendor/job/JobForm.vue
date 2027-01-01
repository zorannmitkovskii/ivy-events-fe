<template>
  <BaseModal :open="open" :title="t('job.card')" @close="$emit('close')">
    <form id="job-form" class="fields" @submit.prevent="save">
      <p v-if="job.agency" class="muted">{{ t('job.agencyWrites') }}</p>
      <template v-else>
        <div class="pair">
          <label>{{ t('job.arrives') }}<input v-model="form.arrivesAt" type="datetime-local" /></label>
          <label>{{ t('job.address') }}<input v-model.trim="form.address" maxlength="300" data-testid="job-address" /></label>
          <label>{{ t('job.contactName') }}<input v-model.trim="form.contactName" maxlength="160" /></label>
          <label>{{ t('job.contactPhone') }}<input v-model.trim="form.contactPhone" type="tel" maxlength="40" /></label>
        </div>
        <label>{{ t('job.duties') }}<textarea v-model.trim="form.duties" rows="4" maxlength="4000" data-testid="job-duties"></textarea></label>
      </template>
      <label>{{ t('job.schedule') }}<textarea v-model.trim="form.schedule" rows="5" maxlength="4000" :placeholder="t('job.scheduleHint')" data-testid="job-schedule"></textarea></label>
      <p class="muted">{{ t('job.asksAgain') }}</p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </form>
    <template #footer>
      <button type="button" class="dialog-btn" @click="$emit('close')">{{ t('common.cancel') }}</button>
      <button type="submit" form="job-form" class="dialog-btn dialog-btn--main" :disabled="busy" data-testid="job-save">{{ t('common.save') }}</button>
    </template>
  </BaseModal>
</template>

<script setup>
/** Writing the work order; of an agency's one only the plan inside the team is the vendor's own (VD-52). */
import { reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import { getErrorMessage } from '@/services/apiError'
import { vendorJobsService } from '@/services/vendorJobs.service'
import { fromLocalInput, toLocalInput } from '@/utils/localMoment'

const props = defineProps({ open: { type: Boolean, default: false }, job: { type: Object, required: true } })
const emit = defineEmits(['close', 'saved'])

const { t } = useI18n()
const form = reactive({ address: '', contactName: '', contactPhone: '', arrivesAt: '', duties: '', schedule: '' })
const busy = ref(false)
const error = ref('')

watch(() => props.open, (open) => {
  if (!open) return
  error.value = ''
  for (const key of Object.keys(form)) form[key] = props.job[key] ?? ''
  form.arrivesAt = toLocalInput(props.job.arrivesAt)
})

async function save() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    emit('saved', await vendorJobsService.write(props.job.bookingId, { ...form, arrivesAt: fromLocalInput(form.arrivesAt) }))
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped src="./job.css"></style>
