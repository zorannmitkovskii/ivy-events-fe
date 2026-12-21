<template>
  <form class="account-card" novalidate @submit.prevent="save">
    <h2>{{ t('account.profile.title') }}</h2>
    <p class="hint">{{ t('account.profile.hint') }}</p>
    <div class="account-fields">
      <label class="account-field">
        {{ t('account.profile.firstName') }}
        <input v-model="form.firstName" maxlength="100" autocomplete="given-name" data-testid="account-first-name" />
      </label>
      <label class="account-field">
        {{ t('account.profile.lastName') }}
        <input v-model="form.lastName" maxlength="100" autocomplete="family-name" data-testid="account-last-name" />
      </label>
      <label class="account-field">
        {{ t('account.profile.email') }}
        <input :value="account.email" type="email" readonly />
      </label>
      <label class="account-field">
        {{ t('account.profile.language') }}
        <select v-model="form.language" data-testid="account-language">
          <option value="mk">Македонски</option>
          <option value="sq">Shqip</option>
          <option value="en">English</option>
        </select>
      </label>
    </div>
    <div class="account-actions">
      <button class="btn btn-primary" type="submit" :disabled="!complete || saving" data-testid="account-save">
        {{ t('account.profile.save') }}
      </button>
      <p v-if="saved" class="account-ok" role="status">{{ t('account.profile.saved') }}</p>
      <p v-if="error" class="account-error" role="alert">{{ error }}</p>
    </div>
  </form>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { accountService } from '@/services/account.service'
import { getErrorMessage } from '@/services/apiError'
import { emailLang, refreshAccessToken } from '@/services/auth.service'

const props = defineProps({ account: { type: Object, required: true } })
const emit = defineEmits(['saved'])

const { t } = useI18n()

const form = reactive({
  firstName: props.account.firstName || '',
  lastName: props.account.lastName || '',
  // Nothing chosen yet: offer the language they are reading in.
  language: props.account.language || emailLang(),
})
const saving = ref(false)
const saved = ref(false)
const error = ref('')

const complete = computed(() => !!form.firstName.trim() && !!form.lastName.trim())
watch(form, () => { saved.value = false })

async function save() {
  if (!complete.value || saving.value) return
  saving.value = true
  saved.value = false
  error.value = ''
  try {
    const account = await accountService.update(form)
    // The name in the sidebar comes from the token. Saved is saved, though:
    // if this fails, the new name simply appears with the next token.
    await refreshAccessToken().catch(() => null)
    emit('saved', account)
    saved.value = true
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    saving.value = false
  }
}
</script>
