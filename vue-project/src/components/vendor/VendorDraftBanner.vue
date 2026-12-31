<template>
  <section class="draft-banner" data-testid="vendor-draft">
    <div class="text">
      <template v-if="draft.withdrawn">
        <h2>{{ t('vendorDraft.withdrawnTitle') }}</h2>
        <p>{{ t('vendorDraft.withdrawnText') }}</p>
      </template>
      <template v-if="draft.state">
        <h2>{{ t(`vendorDraft.${draft.state}.title`) }}</h2>
        <p>{{ t(`vendorDraft.${draft.state}.text`) }}</p>
        <p v-if="draft.note" class="reason"><b>{{ t('vendorStatus.reason') }}:</b> {{ draft.note }}</p>
      </template>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </div>
    <div class="tools">
      <RouterLink v-if="draft.state" class="btn btn-ghost btn-sm" :to="{ name: 'vendor.microsite.preview' }">{{ t('vendorDraft.preview') }}</RouterLink>
      <template v-if="isOwner">
        <button v-if="draft.withdrawn" type="button" class="btn btn-primary btn-sm" :disabled="busy" data-testid="republish" @click="run(() => vendorApplicationService.setVisible(true))">{{ t('vendorDraft.republish') }}</button>
        <button v-if="draft.state === 'SUBMITTED'" type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="run(vendorApplicationService.takeBackDraft)">{{ t('vendorDraft.takeBack') }}</button>
        <template v-else-if="draft.state">
          <button v-if="draft.changed?.length" type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="discard">{{ t('vendorDraft.discard') }}</button>
          <button type="button" class="btn btn-primary btn-sm" :disabled="busy" data-testid="submit-draft" @click="run(vendorApplicationService.submitDraft)">{{ t('vendorDraft.submit') }}</button>
        </template>
      </template>
    </div>
  </section>
</template>

<script setup>
/**
 * Changes to a profile that is already public (VD-10): they are private until an administrator
 * approves them, and everybody keeps reading the approved version.
 */
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { vendorApplicationService } from '@/services/vendorDirectory.service'
import { useVendorApplication } from '@/composables/useVendorApplication'
import { confirmDialog } from '@/composables/useConfirm'
import { hasRole } from '@/services/auth.service'
import { getErrorMessage } from '@/services/apiError'

defineProps({ draft: { type: Object, required: true } })

const { t } = useI18n()
const { replace } = useVendorApplication()
const isOwner = hasRole('VENDOR')
const busy = ref(false)
const error = ref('')

async function run(action) {
  busy.value = true
  error.value = ''
  try {
    const answer = await action()
    replace(answer?.data?.data ?? answer?.data ?? answer)
    return true
  } catch (e) {
    error.value = getErrorMessage(e)
    return false
  } finally {
    busy.value = false
  }
}

async function discard() {
  if (!await confirmDialog(t('vendorDraft.discardAsk'), { confirmLabel: t('vendorDraft.discard'), danger: true })) return
  // The forms on screen still hold the thrown away words.
  if (await run(vendorApplicationService.discardDraft)) window.location.reload()
}
</script>

<style scoped>
.draft-banner { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 20px; margin-bottom: 18px; padding: 14px 18px; border: 1px solid var(--line); border-left: 4px solid var(--gold); border-radius: 10px; background: var(--card); }
.text { flex: 1 1 320px; min-width: 0; }
h2 { margin: 0; font-size: 17px; }
p { margin: 4px 0 0; font-size: 14px; color: var(--ink-2); overflow-wrap: anywhere; }
.tools { display: flex; flex-wrap: wrap; gap: 8px; }
.error { color: var(--rose-ink); }
</style>
