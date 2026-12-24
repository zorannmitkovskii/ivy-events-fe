<template>
  <section v-if="!account.hasPassword" class="account-card">
    <h2>{{ t('account.password.title') }}</h2>
    <p class="hint" data-testid="account-google">{{ t('account.password.google') }}</p>
  </section>
  <form v-else class="account-card" novalidate @submit.prevent="save">
    <h2>{{ t('account.password.title') }}</h2>
    <p class="hint">{{ t('account.password.hint') }}</p>
    <!-- So a password manager knows whose password this is. -->
    <input type="text" :value="account.email" autocomplete="username" hidden readonly />
    <div class="account-fields">
      <label class="account-field wide">
        {{ t('account.password.current') }}
        <input v-model="current" type="password" autocomplete="current-password" data-testid="password-current" />
      </label>
      <label class="account-field">
        {{ t('account.password.next') }}
        <input v-model="next" type="password" autocomplete="new-password" data-testid="password-next" />
      </label>
      <label class="account-field">
        {{ t('account.password.repeat') }}
        <input v-model="repeat" type="password" autocomplete="new-password" data-testid="password-repeat" />
      </label>
    </div>
    <ul v-if="next" class="account-rules">
      <li v-for="rule in PASSWORD_RULES" :key="rule" :class="{ met: !problems.includes(rule) }">
        {{ t(`account.password.rules.${rule}`) }}
      </li>
    </ul>
    <p v-if="repeat && repeat !== next" class="account-error" role="alert">{{ t('account.password.mismatch') }}</p>
    <div class="account-actions">
      <button class="btn btn-primary" type="submit" :disabled="!ready || saving" data-testid="password-save">
        {{ t('account.password.save') }}
      </button>
      <p v-if="done" class="account-ok" role="status">{{ t('account.password.saved') }}</p>
      <p v-if="error" class="account-error" role="alert">{{ error }}</p>
    </div>
  </form>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { getErrorMessage } from '@/services/apiError'
import { changeOwnPassword } from '@/services/auth.service'
import { PASSWORD_RULES, passwordProblems } from '@/utils/passwordRules'

const props = defineProps({ account: { type: Object, required: true } })
const { t } = useI18n()

const current = ref('')
const next = ref('')
const repeat = ref('')
const saving = ref(false)
const done = ref(false)
const error = ref('')

const problems = computed(() => passwordProblems(next.value))
const ready = computed(() => !!current.value && !problems.value.length && repeat.value === next.value)

async function save() {
  if (!ready.value || saving.value) return
  saving.value = true
  done.value = false
  error.value = ''
  try {
    await changeOwnPassword({
      email: props.account.email,
      currentPassword: current.value,
      newPassword: next.value,
      lang: props.account.language,
    })
    current.value = next.value = repeat.value = ''
    done.value = true
  } catch (failure) {
    error.value = getErrorMessage(failure, {
      401: t('account.password.wrong'),
      429: t('auth.tooManyAttempts'),
    })
  } finally {
    saving.value = false
  }
}
</script>
