<template>
  <!--
    The agency planning a couple's own wedding, and the couple's way to end it.
    Absent when no agency does, and when the agency owns the event itself.
  -->
  <section v-if="agency" class="event-agency" data-testid="event-agency">
    <div>
      <strong>{{ t('eventAgency.title', { name: agency.agencyName }) }}</strong>
      <p>{{ t(asking ? 'eventAgency.confirm' : 'eventAgency.body') }}</p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </div>
    <div v-if="agency.canDisconnect" class="actions">
      <button v-if="!asking" type="button" class="btn btn-ghost btn-sm" @click="asking = true">
        {{ t('eventAgency.disconnect') }}
      </button>
      <template v-else>
        <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="asking = false">{{ t('common.cancel') }}</button>
        <button type="button" class="btn btn-primary btn-sm" :disabled="busy" @click="disconnect">
          {{ t('eventAgency.confirmAction') }}
        </button>
      </template>
    </div>
  </section>
</template>

<script setup>
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { agencyInviteService } from '@/services/agencyInvite.service'
import { getErrorMessage } from '@/services/apiError'

const props = defineProps({ eventId: { type: String, required: true } })

const { t } = useI18n()
const agency = ref(null)
const asking = ref(false)
const busy = ref(false)
const error = ref('')

async function load(eventId) {
  agency.value = null
  asking.value = false
  try {
    const found = await agencyInviteService.eventAgency(eventId)
    if (eventId === props.eventId) agency.value = found
  } catch {
    // The page's own content does not depend on this card.
  }
}

async function disconnect() {
  busy.value = true
  error.value = ''
  try {
    await agencyInviteService.disconnect(props.eventId)
    agency.value = null
  } catch (e) {
    error.value = getErrorMessage(e)
  } finally {
    busy.value = false
  }
}

watch(() => props.eventId, load, { immediate: true })
</script>

<style scoped>
.event-agency {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  margin-bottom: 18px;
  padding: 18px 24px;
  border: 1px solid var(--dash-cream-border);
  border-radius: var(--dash-radius);
  background: var(--dash-cream-card);
}

.event-agency p {
  margin: 4px 0 0;
  color: var(--dash-muted);
  font-size: 14px;
}

.event-agency .error {
  color: var(--rose-ink, #a3352a);
}

.actions {
  display: flex;
  gap: 8px;
}
</style>
