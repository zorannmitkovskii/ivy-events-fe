<template>
  <form class="auth-form" @submit.prevent="onSubmit">
    <p v-if="passwordResetDone" class="auth-notice" role="status" data-testid="password-reset-done">
      {{ $t('auth.passwordResetDone') }}
    </p>
    <AuthInput
      v-model="email"
      :label="$t('auth.fields.email')"
      :placeholder="$t('auth.placeholders.email')"
      type="email"
      required
      autocomplete="email"
    >
      <template #icon>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
             stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7" />
          <rect x="2" y="4" width="20" height="16" rx="2" />
        </svg>
      </template>
    </AuthInput>

    <AuthInput
      v-model="password"
      :label="$t('auth.fields.password')"
      :placeholder="$t('auth.placeholders.password')"
      type="password"
      required
      autocomplete="current-password"
    >
      <template #icon>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
             stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </svg>
      </template>
    </AuthInput>

    <div class="auth-row">
      <RouterLink class="auth-link" :to="{ name: 'forgot-password', params: { lang }, query: internalRedirect(route.query) }">
        {{ $t('auth.login.forgotPassword') }}
      </RouterLink>
    </div>

    <p v-if="formError" class="auth-error">{{ formError }}</p>

    <ButtonMain
      :label="$t('auth.login.signIn')"
      variant="main"
      type="submit"
      class="auth-submit-btn"
      :loading="isLoading"
      :disabled="!canSubmit"
    />

    <AuthDivider :label="$t('auth.common.orContinue')" />

    <GoogleButton @click="onGoogle" />
  </form>
</template>

<script setup>
import { computed, ref, onMounted } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import AuthDivider from '@/components/auth/AuthDivider.vue';
import AuthInput from '@/components/auth/AuthInput.vue';
import GoogleButton from '@/components/auth/GoogleButton.vue';
import ButtonMain from '@/components/generic/ButtonMain.vue';
import { loginWithCredentials } from '@/services/auth.service';
import { landingAfterAuth } from '@/router/landing';
import { resumePersonalDraft } from '@/composables/usePersonalDraft';
import { resumePendingGoogleSignIn, startGoogleSignIn } from '@/services/googleOAuth';
import { useI18n } from 'vue-i18n';
import { getErrorMessage } from '@/services/apiError';
import { internalRedirect } from '@/utils/internalRedirect';

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const lang = computed(() => route.params.lang || 'mk');

// Brought by the page before, not in the address: that is kept in history and sent to statistics (ST-04).
const email = ref(window.history.state?.email || '');
const password = ref('');
const isLoading = ref(false);
const formError = ref('');
// The reset flow ends here: every device was signed out, this one included.
const passwordResetDone = computed(() => route.query.reset === '1');

const canSubmit = computed(() => {
  return email.value.trim().length > 0 && password.value.length > 0 && !isLoading.value;
});

// Auto-continue Google flow after Keycloak logout redirect
onMounted(() => resumePendingGoogleSignIn(onGoogle));

async function onSubmit() {
  formError.value = '';
  isLoading.value = true;

  try {
    const loginData = await loginWithCredentials(email.value.trim(), password.value);

    if (loginData.mustChangePassword) {
      sessionStorage.setItem('temp_email', email.value.trim());
      sessionStorage.setItem('temp_password', password.value);
      await router.push({ name: 'reset-password', params: { lang: lang.value }, query: { temp: '1', ...internalRedirect(route.query) } });
      return;
    }

    // A guest's invitation draft (INV-104): created and reopened, or — if
    // this account already has an event — reopened with the choice. Never
    // created twice, never merged on its own.
    const resume = await resumePersonalDraft(lang.value, route.query.redirect);
    if (resume) {
      await router.push(resume);
      return;
    }

    await router.push(await landingAfterAuth(lang.value, route.query.redirect));
  } catch (e) {
    formError.value = getErrorMessage(e, {
      401: t('auth.login.badCredentials'),
      429: t('auth.tooManyAttempts'),
    });
  } finally {
    isLoading.value = false;
  }
}

/** `kept` is what a flow that had to sign out first remembered; from the button it is the click. */
function onGoogle(kept) {
  const redirect = kept?.redirect ?? internalRedirect(route.query).redirect;
  startGoogleSignIn({ lang: lang.value, intent: 'login', returnPath: 'auth/login', redirect });
}

</script>

<style scoped>
.auth-submit-btn {
  width: 100%;
  justify-content: center;
}
.auth-notice {
  margin: 0;
  padding: 10px 12px;
  border-radius: 8px;
  font-size: 16px;
  color: var(--ink);
  background: var(--mist);
}
</style>
