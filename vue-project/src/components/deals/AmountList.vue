<template>
  <ul class="amounts" data-testid="amounts">
    <li v-for="amount in amounts" :key="amount.id">
      <p><b>{{ amount.name }}: {{ amount.quantity }} {{ amount.unit }}</b><small>{{ t('amounts.version', { n: amount.version }) }} · {{ t(amount.closed ? 'amounts.closed' : 'amounts.until', { when: momentText(amount.changeUntil, locale) }) }}</small></p>
      <div v-if="open(amount)" class="amounts__open" data-testid="amount-open">
        <p><b>{{ t(mine(amount) ? 'amounts.youAsked' : 'amounts.theyAsk', { from: open(amount).wasQuantity, to: open(amount).quantity }) }}</b></p>
        <p>{{ t('amounts.difference', { amount: signed(open(amount).difference, amount.currency) }) }}</p>
        <p v-if="open(amount).note">{{ open(amount).note }}</p>
        <p v-if="open(amount).afterDeadline">{{ t('amounts.afterDeadline') }}</p>
        <label v-if="!mine(amount)"><span>{{ t(needsWords(amount) ? 'amounts.decision' : 'deals.dates.note') }}</span><input v-model.trim="words" maxlength="1000" data-testid="amount-words" /></label>
        <div class="amounts__actions">
          <button v-if="!mine(amount)" type="button" class="deal-btn deal-btn--main" :disabled="busy || (needsWords(amount) && !words)" data-testid="amount-accept" @click="answer(amount, true)">{{ t('amounts.accept', { n: open(amount).quantity }) }}</button>
          <button type="button" class="deal-btn deal-btn--quiet" :disabled="busy" data-testid="amount-decline" @click="answer(amount, false)">{{ mine(amount) ? t('deals.dates.withdraw') : t('amounts.decline', { n: amount.quantity }) }}</button>
        </div>
      </div>
      <template v-else-if="canAsk">
        <button v-if="asking !== amount.id" type="button" class="deal-btn" data-testid="amount-ask" @click="start(amount)">{{ t('amounts.ask') }}</button>
        <form v-else novalidate @submit.prevent="send(amount)">
          <label><span>{{ t('amounts.newNumber') }}</span><input v-model.number="quantity" type="number" min="0.01" step="any" data-testid="amount-new" /></label>
          <label><span>{{ t('deals.dates.note') }}</span><input v-model.trim="note" maxlength="1000" /></label>
          <p v-if="quantity > 0 && quantity !== amount.quantity" data-testid="amount-difference">{{ t('amounts.difference', { amount: signed((quantity - amount.quantity) * amount.unitPrice, amount.currency) }) }}</p>
          <p v-if="amount.closed">{{ t('amounts.lateHint') }}</p>
          <div class="amounts__actions">
            <button type="button" class="deal-btn" @click="asking = ''">{{ t('common.cancel') }}</button>
            <button type="submit" class="deal-btn deal-btn--main" :disabled="busy || !(quantity > 0) || quantity === amount.quantity" data-testid="amount-send">{{ t('deals.dates.send') }}</button>
          </div>
        </form>
      </template>
      <ol v-if="past(amount).length">
        <li v-for="change in past(amount)" :key="change.id">{{ change.wasQuantity }} → {{ change.quantity }}: {{ t(`amounts.status.${change.status}`) }}<template v-if="change.decisionNote"> ({{ change.decisionNote }})</template></li>
      </ol>
    </li>
  </ul>
</template>

<script setup>
/** The numbers of a booking and the talk about changing them, for either side (VD-40). */
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { momentText } from '@/composables/useAdminNames'
import { formatMoney } from '@/utils/agencyFormat'

const props = defineProps({
  amounts: { type: Array, required: true },
  side: { type: String, required: true, validator: (side) => ['client', 'vendor'].includes(side) },
  canAsk: { type: Boolean, default: true },
  busy: { type: Boolean, default: false },
})
/** `ask(amountId, { quantity, note })`, `answer(amountId, yes, note)` */
const emit = defineEmits(['ask', 'answer'])

const { t, locale } = useI18n()
const asking = ref('')
const quantity = ref(null)
const note = ref('')
const words = ref('')

const open = (amount) => amount.changes.find((change) => change.status === 'ASKED')
const past = (amount) => amount.changes.filter((change) => change.status !== 'ASKED')
const mine = (amount) => open(amount)?.askedBySide === props.side.toUpperCase()
/** Past the deadline the vendor decides in words, never by a bare click. */
const needsWords = (amount) => props.side === 'vendor' && open(amount)?.afterDeadline
const signed = (value, currency) => `${value > 0 ? '+' : ''}${formatMoney(value, currency, locale.value)}`

function start(amount) {
  asking.value = amount.id
  quantity.value = amount.quantity
  note.value = ''
}

function send(amount) {
  emit('ask', amount.id, { quantity: quantity.value, note: note.value || null })
}

function answer(amount, yes) {
  emit('answer', amount.id, yes, words.value || null)
  words.value = ''
}
</script>

<style scoped src="./deals.css"></style>
<style scoped>
.amounts, .amounts ol { margin: 0; padding: 0; list-style: none; font-size: 14px; }
.amounts > li { display: grid; justify-items: start; gap: 8px; padding: 8px 0; }
.amounts p { margin: 0; }
.amounts small, .amounts ol { display: block; color: var(--ink-2, #4b5a52); font-size: 13px; }
.amounts__open { display: grid; gap: 6px; box-sizing: border-box; width: 100%; padding: 12px 14px; border-radius: 10px; background: var(--gold-soft, #f6ecd4); color: #22302a; }
.amounts form { display: grid; gap: 10px; box-sizing: border-box; width: 100%; }
.amounts label { display: grid; gap: 4px; }
.amounts input { box-sizing: border-box; width: 100%; min-height: 44px; padding: 8px 10px; border: 1px solid var(--line, #d9d5ca); border-radius: 8px; background: var(--card, #fff); color: var(--ink, #142019); font: inherit; }
.amounts__actions { display: flex; flex-wrap: wrap; gap: 8px; }
</style>
