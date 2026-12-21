<template>
  <!--
    Where the link in the daily task mail lands. Opening it changes nothing:
    mail programs open links on their own, so it takes a press of the button.
  -->
  <AuthShell>
    <AuthCard>
      <template v-if="done">
        <AuthCardTitle :title="t('taskMailOff.doneTitle')" :subtitle="t('taskMailOff.doneBody')" />
        <RouterLink class="btn btn-primary" :to="`/${lang}`">{{ t('taskMailOff.home') }}</RouterLink>
      </template>
      <template v-else-if="!token">
        <AuthCardTitle :title="t('taskMailOff.brokenTitle')" :subtitle="t('taskMailOff.brokenBody')" />
        <RouterLink class="btn btn-primary" :to="`/${lang}`">{{ t('taskMailOff.home') }}</RouterLink>
      </template>
      <template v-else>
        <AuthCardTitle :title="t('taskMailOff.title')" :subtitle="t('taskMailOff.body')" />
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <button type="button" class="btn btn-primary" :disabled="busy" data-testid="task-mail-off" @click="turnOff">
          {{ t('taskMailOff.button') }}
        </button>
      </template>
    </AuthCard>
  </AuthShell>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute } from 'vue-router'
import AuthShell from '@/components/auth/AuthShell.vue'
import AuthCard from '@/components/auth/AuthCard.vue'
import AuthCardTitle from '@/components/auth/AuthCardTitle.vue'
import { getErrorMessage } from '@/services/apiError'
import { taskMailService } from '@/services/taskMail.service'

const { t } = useI18n()
const route = useRoute()

const lang = computed(() => route.params.lang || 'mk')
const token = computed(() => String(route.query.token || ''))
const busy = ref(false)
const done = ref(false)
const error = ref('')

async function turnOff() {
  busy.value = true
  error.value = ''
  try {
    await taskMailService.unsubscribe(token.value)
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
