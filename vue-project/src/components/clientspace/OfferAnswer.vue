<template>
  <div class="answer" data-testid="offer-answer">
    <p v-if="one.answeredAt" class="said">{{ t(one.status === 'ACCEPTED' ? 'clientSpace.acceptedBy' : 'clientSpace.returnedBy', { name: one.answeredBy || t('clientSpace.you'), at: momentText(one.answeredAt, locale) }) }}</p>
    <p v-if="one.comment" class="comment">{{ one.comment }}</p>
    <template v-if="one.open">
      <p v-if="!may" class="quiet">{{ t('clientSpace.onlyLook') }}</p>
      <form v-else-if="returning" novalidate @submit.prevent="$emit('return', one.offer, comment.trim())">
        <label>{{ t('clientSpace.whatToChange') }}<textarea v-model="comment" rows="4" maxlength="2000" :disabled="busy" data-testid="return-comment"></textarea></label>
        <p class="acts"><button type="submit" class="btn btn-primary btn-sm" :disabled="busy || !comment.trim()" data-testid="return-send">{{ t('clientSpace.sendBack') }}</button>
          <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="returning = false">{{ t('common.cancel') }}</button></p>
      </form>
      <template v-else>
        <p class="quiet">{{ t('clientSpace.acceptMeans', { n: one.offer.version }) }}</p>
        <p class="acts"><button type="button" class="btn btn-primary btn-sm" :disabled="busy" data-testid="offer-accept" @click="$emit('accept', one.offer)">{{ t('clientSpace.accept') }}</button>
          <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" data-testid="offer-return" @click="returning = true">{{ t('clientSpace.askChange') }}</button></p>
      </template>
    </template>
  </div>
</template>

<script setup>
/** The client's answer to one version of an offer (AG-71). */
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { momentText } from '@/composables/useAdminNames'

defineProps({
  one: { type: Object, required: true },
  may: { type: Boolean, default: false },
  busy: { type: Boolean, default: false },
})
defineEmits(['accept', 'return'])
const { t, locale } = useI18n()
const returning = ref(false)
const comment = ref('')
</script>

<style scoped>
.answer, .answer form { display: grid; gap: 10px; }
.answer p { margin: 0; overflow-wrap: anywhere; }
.acts { display: flex; flex-wrap: wrap; gap: 10px; }
.said { font-weight: 600; }
.comment { padding-left: 12px; border-left: 3px solid var(--line, #ddd); white-space: pre-line; }
.quiet { color: var(--ink-3); font-size: 14px; }
.answer label { display: grid; gap: 6px; font-weight: 600; }
.answer textarea { width: 100%; padding: 10px 12px; border: 1px solid var(--line, #ddd); border-radius: 10px; background: var(--card); color: inherit; font: inherit; font-size: 16px; }
</style>
