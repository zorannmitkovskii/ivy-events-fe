<template>
  <section class="whose" data-testid="inquiry-client">
    <template v-if="clientId">
      <RouterLink :to="{ name: 'vendor.clients', query: { client: clientId } }">{{ t('vendorWork.clients.openCard') }}</RouterLink>
      <button type="button" class="btn btn-ghost btn-sm" :disabled="saving" @click="run(() => vendorWorkspaceService.unlinkClient(inquiryId))">{{ t('vendorWork.clients.unlink') }}</button>
    </template>
    <template v-else>
      <button v-for="one in known" :key="one.clientId" type="button" class="btn btn-ghost btn-sm" :disabled="saving" data-testid="client-link" @click="run(() => vendorWorkspaceService.linkClient(inquiryId, one.clientId))">
        {{ t('vendorWork.clients.linkTo', { name: one.name }) }}
      </button>
      <button type="button" class="btn btn-ghost btn-sm" :disabled="saving" data-testid="client-make" @click="run(() => vendorWorkspaceService.linkClient(inquiryId, null))">{{ t('vendorWork.clients.make') }}</button>
    </template>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </section>
</template>

<script setup>
/** Whose request this is in the vendor's own book. Linked only by hand (VD-34). */
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { getErrorMessage } from '@/services/apiError'
import { unwrap, vendorWorkspaceService } from '@/services/vendorWorkspace.service'

const props = defineProps({ inquiryId: { type: String, required: true }, clientId: { type: String, default: null } })
const emit = defineEmits(['changed'])
const { t } = useI18n()
const known = ref([])
const saving = ref(false)
const error = ref('')

watch(() => [props.inquiryId, props.clientId], async ([id, clientId]) => {
  known.value = []
  error.value = ''
  if (clientId) return
  try {
    const found = unwrap(await vendorWorkspaceService.clientSuggestions(id))
    if (id === props.inquiryId) known.value = Array.isArray(found) ? found : []
  } catch {
    // Only a suggestion; a card can still be made.
  }
}, { immediate: true })

async function run(call) {
  saving.value = true
  error.value = ''
  try {
    emit('changed', { clientId: unwrap(await call())?.clientId ?? null })
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.whose { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; margin: 0 0 12px; font-size: 14px; }
.whose a { display: inline-flex; align-items: center; min-height: 44px; font-weight: 600; color: inherit; }
.error { width: 100%; margin: 0; color: var(--rose-ink); }
</style>
