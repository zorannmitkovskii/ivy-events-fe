<template>
  <section class="account-card">
    <h2>{{ t('account.delete.title') }}</h2>
    <p class="hint">{{ t('account.delete.hint') }}</p>
    <div class="account-actions">
      <ButtonMain variant="danger" :disabled="loading" data-testid="account-delete" @click="ask">
        {{ t('account.delete.open') }}
      </ButtonMain>
      <p v-if="error" class="account-error" role="alert">{{ error }}</p>
    </div>
    <DeleteAccountModal :preview="preview" :email="email" @close="preview = null" @deleted="leave" />
  </section>
</template>

<script setup>
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import ButtonMain from '@/components/generic/ButtonMain.vue'
import DeleteAccountModal from '@/components/account/DeleteAccountModal.vue'
import { accountService } from '@/services/account.service'
import { getErrorMessage } from '@/services/apiError'
import { logout } from '@/services/auth.service'
import { clearOnboarding } from '@/store/onboarding.store'

defineProps({ email: { type: String, required: true } })

const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const preview = ref(null)
const loading = ref(false)
const error = ref('')

/** Asked each time: the numbers are about to be acted on. */
async function ask() {
  loading.value = true
  error.value = ''
  try {
    preview.value = await accountService.deletionPreview()
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    loading.value = false
  }
}

async function leave() {
  // First away from the dashboard: signed out under it, its next request would
  // be refused and send the person to the sign-in page instead.
  await router.replace({ name: 'accountDeleted', params: { lang: route.params.lang || 'mk' } })
  logout()
  clearOnboarding()
}
</script>
