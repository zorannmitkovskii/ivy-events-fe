<template>
  <BaseModal :open="open" :title="t('reviews.report.title')" @close="$emit('close')">
    <form :id="id" class="report-form" @submit.prevent="send">
      <p>{{ t('reviews.report.means') }}</p>
      <label>{{ t('reviews.report.why') }}<textarea v-model.trim="reason" rows="3" maxlength="300" required></textarea></label>
      <p v-if="error" role="alert" class="error">{{ error }}</p>
    </form>
    <template #footer>
      <button type="button" class="btn btn-ghost btn-sm" @click="$emit('close')">{{ t('common.cancel') }}</button>
      <button type="submit" :form="id" class="btn btn-primary btn-sm" :disabled="!reason || busy" data-testid="report-send">{{ t('vendorProfile.report') }}</button>
    </template>
  </BaseModal>
</template>

<script setup>
/** Objecting to a review, with why: an administrator reads it (VD-71). */
import { ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import { vendorReviewService } from '@/services/vendorDirectory.service'
import { getErrorMessage } from '@/services/apiError'

const props = defineProps({ reviewId: { type: String, default: '' } })
const emit = defineEmits(['close', 'sent'])
const { t } = useI18n()
const id = useId()
const open = ref(false)
const reason = ref('')
const busy = ref(false)
const error = ref('')

watch(() => props.reviewId, (review) => {
  open.value = Boolean(review)
  reason.value = ''
  error.value = ''
}, { immediate: true })

async function send() {
  if (busy.value) return
  busy.value = true
  try {
    await vendorReviewService.report(props.reviewId, reason.value)
    emit('sent', props.reviewId)
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.report-form label { display: grid; gap: 6px; }
.report-form textarea { background: var(--card, #fff); border: 1px solid var(--line, #d9d4c7); border-radius: 8px; box-sizing: border-box; color: inherit; font: inherit; padding: 9px 10px; width: 100%; }
.error { color: #b3261e; }
</style>
