<template>
  <div class="pay-check" data-testid="payment-check">
    <button
      type="button"
      class="pay-check__btn"
      :disabled="checking || !reference"
      data-testid="payment-check-button"
      @click="check"
    >
      {{ checking ? t('cpay.check.checking') : t('cpay.check.button') }}
    </button>
    <p
      v-if="outcome"
      class="pay-check__text"
      :class="`pay-check__text--${outcome}`"
      role="status"
      aria-live="polite"
      :data-outcome="outcome"
      data-testid="payment-check-result"
    >{{ t(`cpay.check.${outcome}`) }}</p>
  </div>
</template>

<script setup>
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { cpayService } from '@/services/cpay.service'
import { paymentCheckOutcome } from '@/utils/paymentCheck'

/**
 * IVA-10.4 — "Check my payment": asks the server for the state of one payment
 * and says one of three things: paid, still waiting, did not succeed.
 *
 * Emits `paid`, `pending` or `failed` with the answer, so the page around it
 * can reload what the payment bought. A reference the server does not know
 * and a check that could not be made have their own texts; neither is shown
 * as a failed payment.
 */
const props = defineProps({
  reference: { type: String, default: '' },
})
const emit = defineEmits(['paid', 'pending', 'failed'])

const { t } = useI18n()

const checking = ref(false)
/** 'paid' | 'pending' | 'failed' | 'notFound' | 'error' | '' */
const outcome = ref('')

watch(() => props.reference, () => { outcome.value = '' })

async function check() {
  if (checking.value || !props.reference) return
  checking.value = true
  try {
    const response = await cpayService.getPaymentStatus(props.reference)
    const word = response && typeof response === 'object' && 'data' in response ? response.data : response
    const result = paymentCheckOutcome(word)
    outcome.value = result === 'unknown' ? 'error' : result
    if (result !== 'unknown') emit(result)
  } catch (e) {
    const status = e?.status ?? e?.response?.status
    outcome.value = status === 404 ? 'notFound' : 'error'
  } finally {
    checking.value = false
  }
}
</script>

<style scoped>
.pay-check { display: flex; flex-direction: column; gap: 8px; align-items: stretch; }
.pay-check__btn {
  min-height: 44px;
  padding: 10px 16px;
  border-radius: 12px;
  border: 1px solid var(--neutral-300, #ccc);
  background: #fff;
  color: var(--neutral-900, #1a1a1a);
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
}
.pay-check__btn:disabled { opacity: 0.6; cursor: progress; }
.pay-check__btn:focus-visible { outline: 3px solid var(--neutral-900, #1a1a1a); outline-offset: 2px; }
.pay-check__text { margin: 0; font-size: 14px; color: #5f5f5f; }
.pay-check__text--paid { color: #2e7d32; }
.pay-check__text--failed,
.pay-check__text--notFound,
.pay-check__text--error { color: #b71c1c; }
</style>
