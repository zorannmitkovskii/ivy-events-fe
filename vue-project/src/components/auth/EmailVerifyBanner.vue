<template>
  <!--
    A signup is let in before it confirms its e-mail. Until it does, this says
    so — without stopping anything: the code is needed only before publishing
    and paying, and those actions ask for it themselves.
  -->
  <div v-if="visible" class="email-banner" role="status" data-testid="email-verify-banner">
    <div class="email-banner__text">
      <strong>{{ t('auth.verifyLater.bannerTitle') }}</strong>
      <span>{{ info || t('auth.verifyLater.bannerBody', { email }) }}</span>
      <span v-if="error" class="email-banner__error" role="alert">{{ error }}</span>
    </div>
    <div class="email-banner__actions">
      <button
        type="button"
        class="btn btn-primary btn-sm"
        data-testid="email-verify-banner-enter"
        @click="requestEmailVerification()"
      >{{ t('auth.verifyLater.enterCode') }}</button>
      <button
        type="button"
        class="btn btn-ghost btn-sm"
        data-testid="email-verify-banner-resend"
        :disabled="sending || cooldown > 0"
        @click="onResend"
      >{{ cooldown > 0 ? t('auth.verify.resendIn', { s: cooldown }) : t('auth.verifyLater.sendAgain') }}</button>
    </div>
  </div>
</template>

<script setup>
import { computed, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  accountEmail,
  isEmailUnverified,
  requestEmailVerification,
  resendEmailCode,
} from '@/composables/useEmailVerification'

const { t } = useI18n()

const visible = computed(() => isEmailUnverified())
const email = computed(() => accountEmail())

const sending = ref(false)
const info = ref('')
const error = ref('')
const cooldown = ref(0)
const RESEND_WAIT_S = 30
let timer = null

async function onResend() {
  if (sending.value || cooldown.value > 0) return
  sending.value = true
  info.value = ''
  error.value = ''
  try {
    await resendEmailCode()
    info.value = t('auth.verifyLater.sent', { email: email.value })
    cooldown.value = RESEND_WAIT_S
    clearInterval(timer)
    timer = setInterval(() => {
      cooldown.value -= 1
      if (cooldown.value <= 0) clearInterval(timer)
    }, 1000)
  } catch (e) {
    error.value = e?.response?.status === 429 || e?.status === 429
      ? t('auth.verify.resendTooMany')
      : t('auth.verify.resendFailed')
  } finally {
    sending.value = false
  }
}

onUnmounted(() => clearInterval(timer))
</script>

<style scoped>
.email-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin: 0 0 18px;
  padding: 14px 18px;
  border: 1px solid #e6c66e;
  border-radius: 14px;
  background: #fff8e6;
  color: var(--ivy-text, #1f2a24);
}

.email-banner__text {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  font-size: 0.9rem;
  overflow-wrap: anywhere;
}

.email-banner__error {
  color: #a3352a;
}

.email-banner__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.email-banner__actions .btn {
  min-height: 44px;
}

@media (max-width: 640px) {
  .email-banner {
    flex-direction: column;
    align-items: stretch;
  }
}
</style>
