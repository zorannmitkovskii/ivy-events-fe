<template>
  <div class="decision">
    <template v-if="status === 'SENT'">
      <button type="button" class="deal-btn deal-btn--main" :disabled="busy" :data-testid="`accept-${quoteId}`" @click="accept">{{ t('quotes.accept') }}</button>
      <button type="button" class="deal-btn" :disabled="busy" :data-testid="`correct-${quoteId}`" @click="open('correction')">{{ t('deals.answer.correction') }}</button>
      <button type="button" class="deal-btn deal-btn--quiet" :disabled="busy" :data-testid="`decline-${quoteId}`" @click="open('decline')">{{ t('quotes.decline') }}</button>
    </template>
    <button v-else-if="status === 'EXPIRED'" type="button" class="deal-btn deal-btn--main" :disabled="busy" :data-testid="`again-${quoteId}`" @click="open('again')">{{ t('deals.answer.again') }}</button>

    <BaseModal :open="!!asking" :title="t(`deals.answer.${asking || 'decline'}`)" @close="asking = ''">
      <form :id="formId" class="decision__form" @submit.prevent="give">
        <p>{{ t(`deals.answer.${asking || 'decline'}Effect`, { vendor }) }}</p>
        <label :for="`${formId}-words`">{{ t(`deals.answer.${asking || 'decline'}Words`) }}</label>
        <textarea :id="`${formId}-words`" v-model.trim="words" rows="3" maxlength="2000"></textarea>
      </form>
      <template #footer>
        <button type="button" class="deal-btn" @click="asking = ''">{{ t('common.cancel') }}</button>
        <button type="submit" :form="formId" class="deal-btn deal-btn--main" :disabled="busy || (asking !== 'decline' && !words)" data-testid="answer-confirm">{{ t('deals.answer.send') }}</button>
      </template>
    </BaseModal>
  </div>
</template>

<script setup>
/**
 * What a client may do with the last offer, and what each answer means for the
 * date, said before the answer is given (VD-20).
 */
import { ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import { confirmDialog } from '@/composables/useConfirm'

const props = defineProps({
  quoteId: { type: String, required: true },
  status: { type: String, required: true },
  vendor: { type: String, default: '' },
  /** Already written as money. */
  total: { type: String, default: '' },
  busy: { type: Boolean, default: false },
})
const emit = defineEmits(['accept', 'decline', 'correction'])

const { t } = useI18n()
const formId = useId()
const asking = ref('')
const words = ref('')

function open(what) {
  words.value = ''
  asking.value = what
}

async function accept() {
  const question = t('deals.acceptConfirm', { vendor: props.vendor, total: props.total })
  if (await confirmDialog(question, { confirmLabel: t('quotes.accept') })) emit('accept', props.quoteId)
}

function give() {
  if (asking.value !== 'decline' && !words.value) return
  emit(asking.value === 'decline' ? 'decline' : 'correction', props.quoteId, words.value || null)
  asking.value = ''
}
</script>

<style scoped src="./deals.css"></style>
<style scoped>
.decision { display: flex; flex-wrap: wrap; gap: 8px; }
.decision__form { display: grid; gap: 8px; }
.decision__form p { margin: 0; }
.decision__form textarea { padding: 10px; border: 1px solid var(--line, #d9d5ca); border-radius: 10px; background: var(--card, #fff); color: inherit; font: inherit; }
</style>
