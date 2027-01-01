<template>
  <section v-if="versions.length || deliverBy" class="delivered" data-testid="delivered">
    <h4>{{ t('delivery.title') }}</h4>
    <p v-if="deliverBy && !versions.some((one) => one.status === 'RECEIVED')">{{ t('delivery.promised', { date: dayText(deliverBy, locale) }) }}</p>
    <ol>
      <li v-for="one in versions" :key="one.id" data-testid="delivery-version">
        <div><b>{{ t('delivery.version', { n: one.version }) }}</b> · {{ momentText(one.sentAt, locale) }}{{ one.by ? ` · ${one.by}` : '' }} · <span data-testid="delivery-status">{{ t(`delivery.status.${one.status}`) }}{{ one.byHand ? ` (${t('delivery.byHand')})` : '' }}</span></div>
        <p v-if="one.note" class="words">{{ one.note }}</p>
        <p v-if="one.url"><a :href="one.url" target="_blank" rel="noopener noreferrer" data-testid="delivery-link">{{ t('delivery.open') }}</a><template v-if="one.expiresAt"> · {{ t(one.expired ? 'delivery.expired' : 'delivery.until', { when: momentText(one.expiresAt, locale) }) }}</template></p>
        <p v-else-if="one.expired" data-testid="delivery-expired">{{ t('delivery.expired', { when: momentText(one.expiresAt, locale) }) }}</p>
        <p v-if="one.answer" class="words">{{ t('delivery.said', { words: one.answer }) }}</p>
        <div v-if="canAnswer && one.status === 'SENT'" class="answer">
          <template v-if="writing !== one.id">
            <button type="button" class="deal-btn deal-btn--main" :disabled="busy" data-testid="delivery-receive" @click="$emit('answer', one.id, true, null)">{{ t('delivery.receive') }}</button>
            <button type="button" class="deal-btn" :disabled="busy" data-testid="delivery-correct" @click="words = ''; writing = one.id">{{ t('delivery.correct') }}</button>
          </template>
          <form v-else @submit.prevent="$emit('answer', one.id, false, words)">
            <label>{{ t('delivery.what') }}<textarea v-model.trim="words" rows="3" maxlength="1000" required data-testid="delivery-words"></textarea></label>
            <div class="answer">
              <button type="button" class="deal-btn" @click="writing = ''">{{ t('common.cancel') }}</button>
              <button type="submit" class="deal-btn deal-btn--main" :disabled="busy || !words" data-testid="delivery-correct-send">{{ t('delivery.correct') }}</button>
            </div>
          </form>
        </div>
      </li>
    </ol>
  </section>
</template>

<script setup>
/** What was handed over, version by version; only the last one waits for an answer (VD-56). */
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { dayText, momentText } from '@/composables/useAdminNames'

defineProps({
  versions: { type: Array, default: () => [] },
  deliverBy: { type: String, default: null },
  canAnswer: { type: Boolean, default: false },
  busy: { type: Boolean, default: false },
})
defineEmits(['answer'])

const { t, locale } = useI18n()
const writing = ref('')
const words = ref('')
</script>

<style scoped src="./deals.css"></style>
<style scoped>
.delivered { display: grid; gap: 8px; font-size: 14px; }
.delivered h4, .delivered p { margin: 0; }
.delivered h4 { font-size: 15px; }
.delivered ol { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; }
.delivered li { display: grid; gap: 6px; padding-top: 10px; border-top: 1px solid var(--line, #e8e4da); overflow-wrap: anywhere; }
.delivered a { color: inherit; font-weight: 600; }
.words { white-space: pre-line; }
.answer { display: flex; flex-wrap: wrap; gap: 8px; }
.answer form, .answer label { display: grid; gap: 6px; width: 100%; }
.answer textarea { box-sizing: border-box; width: 100%; padding: 8px 10px; border: 1px solid var(--line, #d9d5ca); border-radius: 8px; background: var(--card, #fff); color: inherit; font: inherit; }
</style>
