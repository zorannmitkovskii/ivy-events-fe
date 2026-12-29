<template>
  <BaseModal :open="!!preview" :title="t('account.delete.modalTitle')" @close="close">
    <template v-if="preview">
      <p v-if="preview.blockedBy" class="blocked" role="alert" data-testid="delete-blocked">
        {{ t(`account.delete.blocked.${preview.blockedBy}`) }}
      </p>
      <template v-else>
        <p class="lead">{{ t('account.delete.goes') }}</p>
        <ul class="goes">
          <li>{{ t('account.delete.profile') }}</li>
          <li v-if="preview.events">
            {{ t('account.delete.events', { events: preview.events, guests: preview.guests }) }}
          </li>
          <li v-if="preview.saveTheDates">{{ t('account.delete.saveTheDates', { n: preview.saveTheDates }) }}</li>
          <li v-if="preview.agencyName">{{ t('account.delete.agency', { name: preview.agencyName }) }}</li>
          <li v-if="preview.vendorName">{{ t('account.delete.vendor', { name: preview.vendorName }) }}</li>
        </ul>
        <p v-if="preview.detachedEvents">{{ t('account.delete.detached', { n: preview.detachedEvents }) }}</p>
        <p v-if="preview.keptPayments">{{ t('account.delete.payments', { n: preview.keptPayments }) }}</p>
        <div v-if="preview.activeEvents.length" class="warning" data-testid="delete-active">
          <b>{{ t('account.delete.active') }}</b>
          <ul>
            <li v-for="event in preview.activeEvents" :key="event.name + event.date">
              {{ event.name }}, {{ day(event.date) }}
            </li>
          </ul>
        </div>
        <label class="account-field">
          {{ t('account.delete.typeEmail', { email }) }}
          <input v-model="typed" type="email" autocomplete="off" data-testid="delete-email" @keydown.enter.prevent />
        </label>
        <p v-if="error" class="account-error" role="alert">{{ error }}</p>
      </template>
    </template>
    <template #footer>
      <ButtonMain variant="outline" type="button" :disabled="busy" @click="close">{{ t('common.cancel') }}</ButtonMain>
      <ButtonMain
        v-if="preview && !preview.blockedBy"
        variant="danger"
        type="button"
        :disabled="!matches"
        :loading="busy"
        data-testid="delete-confirm"
        @click="confirm"
      >{{ t('account.delete.confirm') }}</ButtonMain>
    </template>
  </BaseModal>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import ButtonMain from '@/components/generic/ButtonMain.vue'
import { accountService } from '@/services/account.service'
import { getErrorMessage } from '@/services/apiError'

const props = defineProps({
  preview: { type: Object, default: null },
  email: { type: String, required: true },
})
const emit = defineEmits(['close', 'deleted'])

const { t } = useI18n()
const typed = ref('')
const busy = ref(false)
const error = ref('')

const matches = computed(() => typed.value.trim().toLowerCase() === props.email.toLowerCase())

watch(() => props.preview, () => {
  typed.value = ''
  error.value = ''
})

/** 2027-06-12 as 12.06.2027; no Date, which would shift it by the time zone. */
const day = (iso) => String(iso).slice(0, 10).split('-').reverse().join('.')

function close() {
  if (!busy.value) emit('close')
}

async function confirm() {
  if (!matches.value || busy.value) return
  busy.value = true
  error.value = ''
  try {
    await accountService.delete(typed.value.trim())
    emit('deleted')
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.lead { margin: 0 0 8px; font-weight: 600; }
.goes { margin: 0 0 14px; padding-left: 20px; }
.warning { margin: 0 0 16px; padding: 12px 14px; border: 1px solid #e0b252; border-left-width: 4px; border-radius: 10px; background: #fff8e6; color: #4a3a12; }
.warning ul { margin: 6px 0 0; padding-left: 20px; }
.blocked { margin: 0; }
</style>
