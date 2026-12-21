<template>
  <section v-if="owned" class="s-card transfer" aria-labelledby="transfer-title" data-testid="event-transfer">
    <h2 id="transfer-title" class="section-title">{{ t('eventTransfer.title') }}</h2>
    <p>{{ t('eventTransfer.body') }}</p>
    <form class="transfer__ask" novalidate @submit.prevent="ask">
      <label for="transfer-email">{{ t('eventTransfer.email') }}</label>
      <div class="transfer__row">
        <input id="transfer-email" v-model.trim="email" type="email" autocomplete="off">
        <button type="submit" class="deal-btn" :disabled="!email || busy">{{ t('eventTransfer.check') }}</button>
      </div>
    </form>
    <p v-if="error" class="transfer__error" role="alert">{{ error }}</p>

    <BaseModal :open="!!preview" :title="t('eventTransfer.confirmTitle')" @close="preview = null">
      <div v-if="preview" class="transfer__preview">
        <p><b>{{ t('eventTransfer.to', { event: preview.eventName, email: preview.toUserEmail }) }}</b></p>
        <p>{{ t('eventTransfer.moves') }}</p>
        <p v-if="preview.continuingEntitlements?.length">{{ t('eventTransfer.packagesStay', { n: preview.continuingEntitlements.length }) }}</p>
        <p>{{ t('eventTransfer.agencyKeeps') }}</p>
        <label class="transfer__check"><input v-model="keepReading" type="checkbox"> {{ t('eventTransfer.keepReading') }}</label>
        <p class="transfer__warning">{{ t('eventTransfer.warning') }}</p>
        <p v-if="error" class="transfer__error" role="alert">{{ error }}</p>
      </div>
      <template #footer>
        <button type="button" class="deal-btn" :disabled="busy" @click="preview = null">{{ t('common.cancel') }}</button>
        <button type="button" class="deal-btn deal-btn--danger" :disabled="busy" data-testid="transfer-confirm" @click="transfer">
          {{ t('eventTransfer.confirm') }}
        </button>
      </template>
    </BaseModal>
  </section>
</template>

<script setup>
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import BaseModal from '@/components/ui/BaseModal.vue'
import { agencyInviteService } from '@/services/agencyInvite.service'
import { eventTransferService } from '@/services/eventTransfer.service'
import { getErrorMessage } from '@/services/apiError'
import { hasRole } from '@/services/auth.service'
import { clearSelectedEvent } from '@/services/eventSelection.service'

/** For the agency's owner, on an event the agency owns: hand it to the couple. */
const props = defineProps({ eventId: { type: String, required: true } })

const { t, locale } = useI18n()
const router = useRouter()
const owned = ref(false)
const email = ref('')
const preview = ref(null)
const keepReading = ref(false)
const busy = ref(false)
const error = ref('')

/** A couple's own event answers with the agency working on it; there is nothing to hand over then. */
async function decide(eventId) {
  owned.value = false
  if (!hasRole('AGENCY')) return
  try {
    const agency = await agencyInviteService.eventAgency(eventId)
    if (eventId === props.eventId) owned.value = !agency
  } catch {
    // Unknown whose it is: better no button than a wrong one.
  }
}

async function guarded(action) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    await action()
  } catch (failure) {
    error.value = failure?.errorCode === 'BR_REFERENCED_ENTITY_NOT_FOUND' ? t('eventTransfer.noAccount') : getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}

const ask = () => guarded(async () => {
  const response = await eventTransferService.preview(props.eventId, email.value)
  keepReading.value = false
  preview.value = response?.data ?? response
})

const transfer = () => guarded(async () => {
  await eventTransferService.transfer(props.eventId, email.value, keepReading.value)
  preview.value = null
  clearSelectedEvent()
  await router.push({ name: 'agency.events', params: { lang: locale.value } })
})

watch(() => props.eventId, decide, { immediate: true })
</script>

<style scoped src="./deals.css"></style>
<style scoped>
.transfer { display: grid; gap: 10px; }
.transfer p { margin: 0; }
.transfer__ask { display: grid; gap: 4px; }
.transfer__row { display: flex; flex-wrap: wrap; gap: 10px; }
.transfer__row input { flex: 1 1 220px; min-height: 44px; padding: 8px 12px; border: 1px solid var(--line, #d9d5ca); border-radius: 10px; }
.transfer__preview { display: grid; gap: 10px; }
.transfer__check { display: flex; align-items: center; gap: 10px; min-height: 44px; }
.transfer__warning { padding: 10px 12px; border-radius: 10px; background: #f7e1df; color: #8c2a24; }
.transfer__error { color: #a4312a; }
</style>
