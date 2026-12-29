<template>
  <!-- "I have a gift code", beside the discount code. It only asks; the cart
       above shows the sum and starts the payment. -->
  <div class="gift-box" data-testid="gift-box">
    <label for="gift-code">{{ t('gift.redeem.label') }}</label>
    <p v-if="applied" class="gift-box__on" role="status" data-testid="gift-applied">
      <span>{{ t('gift.redeem.applied', { code: applied.codeEndsIn }) }}</span>
      <button type="button" data-testid="gift-remove" @click="$emit('remove')">{{ t('gift.redeem.remove') }}</button>
    </p>
    <form v-else class="gift-box__row" @submit.prevent="$emit('check', code.trim())">
      <input
        id="gift-code"
        v-model="code"
        type="text"
        maxlength="64"
        autocomplete="off"
        autocapitalize="characters"
        spellcheck="false"
        :placeholder="t('gift.redeem.placeholder')"
        :aria-invalid="error ? 'true' : undefined"
        :aria-describedby="error ? 'gift-code-error' : undefined"
        data-testid="gift-code"
      />
      <button type="submit" :disabled="!code.trim() || checking" data-testid="gift-check">
        {{ checking ? t('gift.redeem.checking') : t('gift.redeem.check') }}
      </button>
    </form>
    <p v-if="error" id="gift-code-error" class="gift-box__error" role="alert" data-testid="gift-error">{{ error }}</p>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

defineProps({
  /** The server's answer to a good code, or null. */
  applied: { type: Object, default: null },
  checking: { type: Boolean, default: false },
  error: { type: String, default: '' },
})
defineEmits(['check', 'remove'])

const { t } = useI18n()
const code = ref('')
</script>

<style scoped>
.gift-box {
  margin-top: 14px;
  padding: 18px 24px;
  border: 1px solid var(--dash-cream-border);
  border-radius: var(--dash-radius);
  background: var(--dash-cream-card);
  box-shadow: var(--dash-shadow-sm);
}

.gift-box label {
  display: block;
  margin-bottom: 8px;
  font-size: 14px;
  font-weight: 600;
  color: var(--dash-ink);
}

.gift-box__row {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.gift-box__row input {
  flex: 1 1 210px;
  max-width: 320px;
  min-width: 0;
  min-height: 44px;
  box-sizing: border-box;
  padding: 9px 14px;
  border: 1.5px solid var(--dash-cream-border);
  border-radius: 9px;
  background: var(--dash-cream);
  color: var(--dash-ink);
  font: inherit;
  font-size: 16px;
  letter-spacing: 0.02em;
}

.gift-box__row button,
.gift-box__on button {
  min-height: 44px;
  padding: 9px 18px;
  border: 1.5px solid var(--dash-gold);
  border-radius: 9px;
  background: transparent;
  color: var(--dash-ink);
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}

.gift-box__row button:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.gift-box button:focus-visible {
  outline: 3px solid var(--brand-gold, #c4956a);
  outline-offset: 2px;
}

.gift-box__on {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--dash-sage);
}

.gift-box__error {
  margin: 10px 0 0;
  font-size: 14px;
  line-height: 1.45;
  color: #9a5e56;
}
</style>
