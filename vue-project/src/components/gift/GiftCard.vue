<template>
  <!-- The card the couple gets, drawn as on the PDF. Its colours are paper and
       ink, the same in the dark theme. -->
  <figure class="gift-card" :lang="lang" data-testid="gift-card">
    <div class="gift-card__inner">
      <span class="ivy-logo gift-card__logo" role="img" aria-label="Ivy Events"></span>
      <p class="gift-card__title">{{ words.title }}</p>
      <p class="gift-card__names" data-testid="card-names">{{ names || examples }}</p>
      <p v-if="message" class="gift-card__message" data-testid="card-message">{{ message }}</p>
      <p v-if="buyer" class="gift-card__from">{{ words.from(buyer) }}</p>
      <div class="gift-card__code">
        <span>{{ words.code }}</span>
        <strong data-testid="card-code">{{ code || 'IVY-••••-••••-••••' }}</strong>
      </div>
      <p v-if="packageName" class="gift-card__pack">{{ words.pack(packageName) }}</p>
      <p v-if="validUntil" class="gift-card__until">{{ words.until(giftDay(validUntil)) }}</p>
    </div>
  </figure>
</template>

<script setup>
import { computed } from 'vue'
import { CARD_WORDS, giftDay } from '@/utils/gift'

const props = defineProps({
  names: { type: String, default: '' },
  buyer: { type: String, default: '' },
  message: { type: String, default: '' },
  packageName: { type: String, default: '' },
  code: { type: String, default: '' },
  validUntil: { type: String, default: '' },
  lang: { type: String, default: 'mk' },
})

const words = computed(() => CARD_WORDS[props.lang] || CARD_WORDS.mk)
const examples = computed(() => ({ mk: 'Ана и Марко', sq: 'Arta dhe Dritan', en: 'Anna and Mark' }[props.lang] || ''))
</script>

<style scoped>
.gift-card {
  margin: 0;
  padding: 10px;
  border: 1px solid #b89a5a;
  border-radius: 4px;
  background: #fbf8f1;
  color: #3d4a43;
  box-shadow: 0 18px 50px rgba(20, 32, 25, 0.14);
}

.gift-card__inner {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 26px 18px 22px;
  border: 1px solid rgba(184, 154, 90, 0.55);
  text-align: center;
}

.gift-card__logo {
  --logo-h: 26px;
  color: #1e3d30;
  margin-bottom: 8px;
}

.gift-card p {
  margin: 0;
  max-width: 100%;
  overflow-wrap: anywhere;
}

.gift-card__title {
  font-size: 14px;
  letter-spacing: 0.04em;
  color: #8a6222;
}

.gift-card__names {
  font-family: var(--display);
  font-size: clamp(28px, 7vw, 38px);
  line-height: 1.12;
  color: #1e3d30;
}

.gift-card__message {
  margin-top: 4px;
  font-family: var(--display);
  font-size: 17px;
  line-height: 1.5;
  white-space: pre-line;
}

.gift-card__from {
  font-size: 15px;
  color: #1e3d30;
}

.gift-card__code {
  display: flex;
  flex-direction: column;
  gap: 5px;
  width: 100%;
  max-width: 330px;
  box-sizing: border-box;
  margin: 14px 0 6px;
  padding: 13px 10px;
  border-radius: 10px;
  background: #1e3d30;
  color: #fff;
}

.gift-card__code span {
  font-size: 13px;
  color: #dccb9c;
}

.gift-card__code strong {
  font-size: clamp(17px, 5vw, 21px);
  letter-spacing: 0.04em;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.gift-card__pack {
  font-size: 15px;
  color: #1e3d30;
}

.gift-card__until {
  font-size: 13px;
}
</style>
