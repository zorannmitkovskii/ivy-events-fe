<template>
  <AuthShell>

    <AuthCard>
      <!-- Step 1: Enter email -->
      <template v-if="step === 'email'">
        <AuthCardTitle
          :title="isNew ? $t('auth.forgot.newTitle') : $t('auth.forgot.title')"
          :subtitle="isNew ? $t('auth.forgot.newSubtitle') : $t('auth.forgot.subtitle')"
        />

        <form class="auth-form" @submit.prevent="onSendCode">
          <AuthInput
            v-model="email"
            :label="$t('auth.fields.email')"
            :placeholder="$t('auth.fields.emailPlaceholder')"
            type="email"
            autocomplete="email"
            required
          >
            <template #icon>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                   stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7" />
                <rect x="2" y="4" width="20" height="16" rx="2" />
              </svg>
            </template>
          </AuthInput>

          <p v-if="formError" class="error">{{ formError }}</p>

          <ButtonMain
            :label="$t('auth.forgot.cta')"
            variant="main"
            type="submit"
            class="auth-submit-btn"
            :loading="isLoading"
            :disabled="!email"
          />
        </form>
      </template>

      <!-- Step 2: Enter code + new password -->
      <template v-else-if="step === 'code'">
        <AuthCardTitle
          :title="$t('auth.forgot.codeTitle')"
          :subtitle="$t('auth.forgot.sentSubtitle', { email })"
        />

        <button type="button" class="change-email" data-testid="forgot-change-email" @click="changeEmail">
          {{ $t('auth.forgot.changeEmail') }}
        </button>

        <form class="auth-form" @submit.prevent="onConfirmReset">
          <div class="code-field">
            <label class="code-label" for="reset-code">{{ $t('auth.forgot.codeLabel') }}</label>
            <!-- No maxlength: it would cut a pasted "123 456" before the
                 spaces are taken out. -->
            <input
              id="reset-code"
              :value="code"
              type="text"
              inputmode="numeric"
              autocomplete="one-time-code"
              class="code-input"
              :placeholder="'000000'"
              required
              @input="onCodeInput"
            />
          </div>

          <AuthInput
            v-model="newPassword"
            :label="$t('auth.fields.newPassword')"
            :placeholder="$t('auth.fields.passwordPlaceholder')"
            type="password"
            autocomplete="new-password"
            required
          >
            <template #icon>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                   stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
            </template>
          </AuthInput>

          <AuthInput
            v-model="confirmPassword"
            :label="$t('auth.fields.confirmPassword')"
            :placeholder="$t('auth.fields.passwordPlaceholder')"
            type="password"
            autocomplete="new-password"
            required
          >
            <template #icon>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                   stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                <path d="m9 12 2 2 4-4" />
              </svg>
            </template>
          </AuthInput>

          <p v-if="formError" class="error">{{ formError }}</p>

          <ButtonMain
            :label="isNew ? $t('auth.forgot.newCta') : $t('auth.reset.cta')"
            variant="main"
            type="submit"
            class="auth-submit-btn"
            :loading="isLoading"
            :disabled="!code || !newPassword"
          />

          <p v-if="resent" class="resent" role="status" data-testid="forgot-resent">{{ $t('auth.forgot.resent') }}</p>
          <button
            type="button"
            class="resend-btn"
            data-testid="forgot-resend"
            :disabled="isLoading || cooldown > 0"
            @click="onResendCode"
          >
            {{ cooldown > 0 ? $t('auth.verify.resendIn', { s: cooldown }) : $t('auth.forgot.resend') }}
          </button>
        </form>
      </template>

      <!-- Step 3: Success -->
      <template v-else>
        <AuthCardTitle
          :title="$t('auth.reset.successTitle')"
          :subtitle="$t('auth.reset.successSubtitle')"
        />
        <div class="success-message">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="success-icon">
            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
            <polyline points="22 4 12 14.01 9 11.01" />
          </svg>
          <p class="success-text">{{ $t('auth.reset.successMessage') }}</p>
        </div>
      </template>

      <template #footer>
        <RouterLink class="card-footer-link" :to="{ name: 'login', params: { lang }, query: backTo }">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="m12 19-7-7 7-7" /><path d="M19 12H5" />
          </svg>
          {{ $t('auth.forgot.backToLogin') }}
        </RouterLink>
      </template>
    </AuthCard>
  </AuthShell>
</template>

<script setup>
import { computed, onUnmounted, ref } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import AuthShell from "@/components/auth/AuthShell.vue";
import AuthCard from "@/components/auth/AuthCard.vue";
import AuthCardTitle from "@/components/auth/AuthCardTitle.vue";
import AuthInput from "@/components/auth/AuthInput.vue";
import ButtonMain from "@/components/generic/ButtonMain.vue";
import { requestPasswordReset, confirmPasswordReset } from "@/services/auth.service";
import { getErrorMessage } from "@/services/apiError";
import { internalRedirect } from "@/utils/internalRedirect";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const lang = computed(() => route.params.lang || 'mk');

/** Where they were headed when they were asked to sign in; it survives the reset. */
const backTo = computed(() => internalRedirect(route.query));

/** Opened from the mail of an account made for them: there is no password to have forgotten (AD-04). */
const isNew = computed(() => route.query.new === '1');

const step = ref('email'); // 'email' | 'code' | 'done'
const email = ref("");
const code = ref("");
const newPassword = ref("");
const confirmPassword = ref("");
const isLoading = ref(false);
const formError = ref("");

const CODE_LENGTH = 6;
/** The same wait as on the verify page; the service allows five codes a minute. */
const RESEND_WAIT_S = 30;
const cooldown = ref(0);
const resent = ref(false);
let timer = null;

function startCooldown() {
  cooldown.value = RESEND_WAIT_S;
  clearInterval(timer);
  timer = setInterval(() => {
    cooldown.value -= 1;
    if (cooldown.value <= 0) clearInterval(timer);
  }, 1000);
}
onUnmounted(() => clearInterval(timer));

/** Digits only, so the whole code can be pasted as it stands in the e-mail. */
function onCodeInput(event) {
  code.value = event.target.value.replace(/\D/g, "").slice(0, CODE_LENGTH);
  event.target.value = code.value;
}

function changeEmail() {
  step.value = 'email';
  code.value = "";
  formError.value = "";
  resent.value = false;
}

const sendError = (e) => getErrorMessage(e, { 429: t('auth.verify.resendTooMany') }) || t('auth.forgot.error');

async function onSendCode() {
  formError.value = "";
  isLoading.value = true;
  try {
    await requestPasswordReset(email.value);
    step.value = 'code';
    startCooldown();
  } catch (e) {
    formError.value = sendError(e);
  } finally {
    isLoading.value = false;
  }
}

async function onResendCode() {
  formError.value = "";
  resent.value = false;
  isLoading.value = true;
  try {
    await requestPasswordReset(email.value);
    resent.value = true;
    code.value = "";
    startCooldown();
  } catch (e) {
    formError.value = sendError(e);
  } finally {
    isLoading.value = false;
  }
}

async function onConfirmReset() {
  formError.value = "";

  if (newPassword.value.length < 8) {
    formError.value = t('auth.reset.minLength');
    return;
  }
  if (newPassword.value !== confirmPassword.value) {
    formError.value = t('auth.reset.mismatch');
    return;
  }

  isLoading.value = true;
  try {
    await confirmPasswordReset(email.value, code.value, newPassword.value);
  } catch (e) {
    formError.value = getErrorMessage(e, {
      400: t('auth.forgot.invalidCode'),
      401: t('auth.forgot.invalidCode'),
      422: t('auth.forgot.invalidCode'),
      429: t('auth.tooManyAttempts'),
    });
    return;
  } finally {
    isLoading.value = false;
  }

  // The reset signs every device out, so the flow ends on the login page,
  // which says so. The success step stays as the fallback if that fails.
  step.value = 'done';
  try {
    await router.replace({ name: 'login', params: { lang: lang.value }, query: { reset: '1', ...backTo.value } });
  } catch {
    // The success step is on screen, with its link to the login page.
  }
}
</script>

<style>
@import "@/assets/styles/auth/auth.css";
</style>

<style scoped>
.auth-submit-btn { width: 100%; justify-content: center; }
.card-footer-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: var(--neutral-500);
  text-decoration: none;
  transition: color 0.2s ease;
}
.card-footer-link:hover { color: var(--brand-gold); }
.error {
  color: var(--error, #e53935);
  font-size: 13px;
  margin: 0 0 8px;
}
.success-message {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  padding: 24px 0;
  text-align: center;
}
.success-icon {
  color: var(--brand-gold, #c9a96e);
}
.success-text {
  font-size: 14px;
  color: var(--neutral-600, #666);
  line-height: 1.5;
  margin: 0;
}

/* Code input */
.code-field {
  display: grid;
  gap: 8px;
}
.code-label {
  font-size: 14.5px;
  font-weight: 600;
  color: var(--ink-2);
}
.code-input {
  width: 100%;
  border: 1px solid var(--neutral-300);
  border-radius: 12px;
  padding: 14px 16px;
  font-size: 24px;
  font-weight: 700;
  letter-spacing: 0.5em;
  text-align: center;
  color: var(--neutral-900);
  background: color-mix(in srgb, var(--bg-main, #f8f6f1) 30%, transparent);
  outline: none;
  transition: border-color 0.2s;
}
.code-input:focus {
  border-color: var(--brand-gold, #c9a96e);
  box-shadow: 0 0 0 3px rgba(200, 162, 77, 0.15);
}
.code-input::placeholder {
  color: var(--neutral-300);
  letter-spacing: 0.5em;
}

.resend-btn {
  display: block;
  width: 100%;
  min-height: 48px;
  padding: 8px;
  border: none;
  background: none;
  font-size: 16px;
  font-weight: 600;
  color: var(--ink-2);
  cursor: pointer;
  font-family: inherit;
  transition: color 0.15s;
}
.resend-btn:hover { color: var(--ivy); }

.change-email {
  justify-self: start;
  align-self: flex-start;
  min-height: 48px;
  margin: -14px 0 8px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--ink);
  font: inherit;
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}

.resent {
  margin: 0;
  color: var(--ink-2);
}

.change-email:focus-visible,
.resend-btn:focus-visible {
  outline: 3px solid var(--moss);
  outline-offset: 2px;
}
.resend-btn:disabled { opacity: 0.5; cursor: not-allowed; }
</style>
