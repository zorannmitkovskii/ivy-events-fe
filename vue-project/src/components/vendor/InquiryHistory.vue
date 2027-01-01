<template>
  <details class="history" data-testid="inquiry-history" @toggle="open = $event.target.open">
    <summary>{{ t('vendorWork.inbox.history.title') }}</summary>
    <p v-if="failed" class="history__error" role="alert">{{ t('vendorWork.inbox.history.failed') }}</p>
    <ol v-else-if="steps?.length">
      <li v-for="(step, index) in steps" :key="index">
        <b>{{ t(`vendorWork.workflow.${step.from}`) }} → {{ t(`vendorWork.workflow.${step.to}`) }}</b>
        <small>{{ momentText(step.at, locale) }}<template v-if="step.cause"> · {{ t(`vendorWork.inbox.history.cause.${step.cause}`) }}</template></small>
        <span v-if="step.lost && step.lost !== 'OTHER'">{{ t(`vendorWork.lost.${step.lost}`) }}</span>
        <span v-if="step.reason">{{ step.reason }}</span>
      </li>
    </ol>
    <p v-else-if="steps">{{ t('vendorWork.inbox.history.none') }}</p>
    <RouterLink v-if="isOwner" class="history__all" :to="{ name: 'vendor.history', query: { inquiry: inquiryId } }">{{ t('vendorHistory.follow') }}</RouterLink>
  </details>
</template>

<script setup>
/** Every stage one inquiry went through, read by the vendor's own people only (VD-15). */
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { momentText } from '@/composables/useAdminNames'
import { hasRole } from '@/services/auth.service'
import { unwrap, vendorWorkspaceService } from '@/services/vendorWorkspace.service'

/** `stage` is here so a move made while the list is open reads it again. */
const props = defineProps({ inquiryId: { type: String, required: true }, stage: { type: String, default: '' } })

const { t, locale } = useI18n()
const isOwner = hasRole('VENDOR')
const open = ref(false)
const steps = ref(null)
const failed = ref(false)

watch(() => [open.value, props.inquiryId, props.stage], async () => {
  if (!open.value) return
  const id = props.inquiryId
  try {
    const found = unwrap(await vendorWorkspaceService.history(id)) ?? []
    if (id !== props.inquiryId) return
    steps.value = found
    failed.value = false
  } catch {
    failed.value = true
  }
})
</script>

<style scoped>
.history { margin-top: 18px; padding-top: 12px; border-top: 1px solid var(--line); font-size: 14px; }
.history summary { min-height: 44px; display: flex; align-items: center; cursor: pointer; font-weight: 600; }
.history ol { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; }
.history li { display: grid; gap: 2px; }
.history b { font-weight: 600; }
.history small { color: var(--ink-3); }
.history span { overflow-wrap: anywhere; }
.history__all { display: inline-block; margin-top: 10px; color: inherit; }
.history__error { color: var(--rose-ink); }
</style>
