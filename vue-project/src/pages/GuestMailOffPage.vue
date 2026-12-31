<template>
  <!-- Opening it changes nothing: mail programs open links on their own. -->
  <AuthShell>
    <AuthCard>
      <template v-if="done || !code">
        <AuthCardTitle :title="t(done ? 'taskMailOff.doneTitle' : 'taskMailOff.brokenTitle')" :subtitle="t(done ? 'guestMail.offPage.done' : 'saveTheDate.mailOff.broken')" />
      </template>
      <template v-else>
        <AuthCardTitle :title="t('guestMail.offPage.title')" :subtitle="t('guestMail.offPage.body')" />
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <button type="button" class="btn btn-primary" :disabled="busy" data-testid="guest-mail-off" @click="turnOff">{{ t('taskMailOff.button') }}</button>
      </template>
    </AuthCard>
  </AuthShell>
</template>

<script setup>
/** A guest who wants no more mail about one event (AG-102). */
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import AuthShell from '@/components/auth/AuthShell.vue'
import AuthCard from '@/components/auth/AuthCard.vue'
import AuthCardTitle from '@/components/auth/AuthCardTitle.vue'
import { getErrorMessage } from '@/services/apiError'
import { guestLinksService } from '@/services/guestLinks.service'

const { t } = useI18n()
const code = String(useRoute().query.c || '')
const busy = ref(false)
const done = ref(false)
const error = ref('')

async function turnOff() {
  busy.value = true
  error.value = ''
  try {
    await guestLinksService.mailOff(code)
    done.value = true
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.btn { justify-content: center; }
.error { margin: 0 0 12px; color: var(--rose-ink, #a3352a); }
</style>
