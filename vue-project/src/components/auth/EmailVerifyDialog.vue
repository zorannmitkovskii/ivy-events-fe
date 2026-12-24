<template>
  <!--
    The e-mail code, asked for when an action needs a confirmed address
    (publishing, paying) or from the dashboard banner. One for the whole app,
    drawn from App.vue; useEmailVerification.js opens it and waits for it.
  -->
  <BaseModal :open="emailVerificationState.open" :title="t('auth.verifyLater.dialogTitle')" @close="close">
    <form class="email-verify" data-testid="email-verify-dialog" @submit.prevent="onConfirm">
      <p class="email-verify__text">{{ t('auth.verifyLater.dialogBody', { email }) }}</p>
      <label class="email-verify__field">
        <span>{{ t('auth.verifyLater.codeLabel') }}</span>
        <input
          v-model="code"
          class="email-verify__input"
          type="text"
          inputmode="numeric"
          autocomplete="one-time-code"
          maxlength="6"
          data-testid="email-verify-code"
          :aria-invalid="error ? 'true' : null"
        />
      </label>
      <p v-if="error" class="email-verify__error" role="alert" data-testid="email-verify-error">{{ error }}</p>
      <p v-if="info" class="email-verify__info" role="status" data-testid="email-verify-info">{{ info }}</p>
      <button
        type="button"
        class="email-verify__link"
        data-testid="email-verify-resend"
        :disabled="resending || cooldown > 0"
        @click="onResend"
      >
        {{ cooldown > 0 ? t('auth.verify.resendIn', { s: cooldown }) : t('auth.verifyLater.sendAgain') }}
      </button>
    </form>
    <template #footer>
      <button type="button" class="email-verify__btn" data-testid="email-verify-cancel" @click="close">
        {{ t('common.cancel') }}
      </button>
      <button
        type="button"
        class="email-verify__btn email-verify__btn--main"
        data-testid="email-verify-confirm"
        :disabled="!code.trim() || loading"
        @click="onConfirm"
      >
        {{ t('auth.verifyLater.confirm') }}
      </button>
    </template>
  </BaseModal>
</template>

<script setup>
import { computed, onUnmounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import BaseModal from "@/components/ui/BaseModal.vue";
import { getErrorMessage } from "@/services/apiError";
import {
  emailVerificationState,
  accountEmail,
  confirmEmailCode,
  resendEmailCode,
  settleEmailVerification,
} from "@/composables/useEmailVerification";

const { t } = useI18n();

const code = ref("");
const error = ref("");
const info = ref("");
const loading = ref(false);
const resending = ref(false);
const cooldown = ref(0);
const RESEND_WAIT_S = 30;
let timer = null;

const email = computed(() => {
  void emailVerificationState.open;
  return accountEmail();
});

// A fresh form every time it opens.
watch(() => emailVerificationState.open, (open) => {
  if (!open) return;
  code.value = "";
  error.value = "";
  info.value = "";
});

function close() {
  settleEmailVerification(false);
}

async function onConfirm() {
  if (!code.value.trim() || loading.value) return;
  error.value = "";
  loading.value = true;
  try {
    await confirmEmailCode(code.value);
  } catch (e) {
    const bad = t("auth.verify.badCode");
    error.value = getErrorMessage(e, { 400: bad, 401: bad, 422: bad, 429: t("auth.tooManyAttempts") });
  } finally {
    loading.value = false;
  }
}

async function onResend() {
  if (resending.value || cooldown.value > 0) return;
  error.value = "";
  info.value = "";
  resending.value = true;
  try {
    await resendEmailCode();
    info.value = t("auth.verifyLater.sent", { email: email.value });
    code.value = "";
    cooldown.value = RESEND_WAIT_S;
    clearInterval(timer);
    timer = setInterval(() => {
      cooldown.value -= 1;
      if (cooldown.value <= 0) clearInterval(timer);
    }, 1000);
  } catch (e) {
    error.value = e?.response?.status === 429 || e?.status === 429
      ? t("auth.verify.resendTooMany")
      : t("auth.verify.resendFailed");
  } finally {
    resending.value = false;
  }
}

onUnmounted(() => clearInterval(timer));
</script>

<style scoped>
.email-verify {
  display: grid;
  gap: 12px;
}

.email-verify__text {
  margin: 0;
  overflow-wrap: anywhere;
}

.email-verify__field {
  display: grid;
  gap: 6px;
  font-size: 14px;
  font-weight: 600;
}

.email-verify__input {
  min-height: 48px;
  padding: 8px 14px;
  border: 1px solid var(--line, #d9d5ca);
  border-radius: 10px;
  font-size: 22px;
  letter-spacing: 0.3em;
  text-align: center;
}

.email-verify__input:focus-visible {
  outline: 2px solid var(--ivy, #1f4d3a);
  outline-offset: 2px;
}

.email-verify__error {
  margin: 0;
  color: #a4312a;
  font-size: 14px;
  font-weight: 600;
}

.email-verify__info {
  margin: 0;
  color: var(--ink-2, #4a4a4a);
  font-size: 14px;
}

.email-verify__link {
  justify-self: start;
  min-height: 44px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--ivy, #1f4d3a);
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 4px;
  cursor: pointer;
}

.email-verify__link:disabled {
  color: var(--ink-3, #6b665e);
  cursor: default;
}

.email-verify__btn {
  min-height: 44px;
  padding: 8px 18px;
  border: 1px solid var(--line, #d9d5ca);
  border-radius: 10px;
  background: var(--card, #fff);
  color: var(--ink, #142019);
  font-size: 15px;
}

.email-verify__btn--main {
  border-color: var(--ivy, #1f4d3a);
  background: var(--ivy, #1f4d3a);
  color: var(--on-ivy, #fff);
}

.email-verify__btn:disabled {
  opacity: 0.6;
}

.email-verify__btn:focus-visible {
  outline: 2px solid var(--ivy, #1f4d3a);
  outline-offset: 2px;
}
</style>
