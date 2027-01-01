<template>
  <ul v-if="documents.length" class="papers">
    <li v-for="one in documents" :key="one.id" data-testid="invoice-row">
      <p><b>{{ t(`finance.papers.kinds.${one.kind}`) }} {{ one.number }}</b> · {{ money(one.amount, one.currency) }}</p>
      <p class="quiet">{{ [`${one.issuer} → ${one.buyer}`, dayText(one.issuedOn, locale), one.dueOn && `${t('finance.papers.due')}: ${dayText(one.dueOn, locale)}`, corrected(one)].filter(Boolean).join(' · ') }}</p>
      <p :class="one.shared ? 'seen' : 'quiet'">{{ t(one.shared ? 'finance.papers.seen' : 'finance.papers.hidden') }}</p>
      <p class="acts">
        <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="$emit('open', one)">{{ t('finance.papers.download') }}</button>
        <template v-if="mayEdit">
          <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" data-testid="invoice-share" @click="$emit('share', one)">{{ t(one.shared ? 'finance.papers.hide' : 'finance.papers.share') }}</button>
          <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="$emit('remove', one)">{{ t('common.delete') }}</button>
        </template>
      </p>
    </li>
  </ul>
  <p v-else class="quiet">{{ t('finance.papers.none') }}</p>
</template>

<script setup>
/** Invoices and their corrections, and whether the client sees them (AG-97, VD-59). */
import { useI18n } from 'vue-i18n'
import { dayText } from '@/composables/useAdminNames'
import { useFinance } from '@/composables/useFinance'

const props = defineProps({
  documents: { type: Array, required: true },
  mayEdit: { type: Boolean, default: false },
  busy: { type: Boolean, default: false },
})
defineEmits(['open', 'share', 'remove'])
const { t, locale } = useI18n()
const { money } = useFinance()
const corrected = (one) => one.corrects && t('finance.papers.correctionOf', { number: props.documents.find((other) => other.id === one.corrects)?.number })
</script>

<style scoped src="./finance-lists.css"></style>
