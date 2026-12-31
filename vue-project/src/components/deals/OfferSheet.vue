<template>
  <div class="offer-sheet" data-testid="offer-sheet">
    <ul>
      <li v-for="(item, index) in quote.items ?? []" :key="item.id ?? index">
        <span>{{ item.description }}<template v-if="Number(item.quantity) !== 1 || item.unit"> × {{ Number(item.quantity) }}{{ item.unit ? ` ${item.unit}` : '' }}</template>
          <small v-if="item.optionalAddOn"> ({{ t('quotes.optional') }})</small></span>
        <span class="sum">{{ money(item.lineTotal) }}</span>
      </li>
      <li v-if="Number(quote.travelAmount) > 0"><span>{{ t('deals.travel') }}</span><span class="sum">{{ money(quote.travelAmount) }}</span></li>
      <li v-if="Number(quote.discountAmount) > 0"><span>{{ t('deals.discount') }}</span><span class="sum">−{{ money(quote.discountAmount) }}</span></li>
      <li v-if="Number(quote.taxAmount) > 0"><span>{{ t('deals.tax') }}</span><span class="sum">{{ money(quote.taxAmount) }}</span></li>
      <li class="all"><b>{{ t('quotes.total') }}</b><b class="sum" data-testid="offer-total">{{ money(quote.total) }}</b></li>
    </ul>
    <dl>
      <div v-if="Number(quote.depositAmount) > 0"><dt>{{ t('quotes.deposit') }}</dt><dd>{{ money(quote.depositAmount) }}</dd></div>
      <div v-if="quote.startsAt"><dt>{{ t('deals.term') }}</dt><dd>{{ termText(quote.startsAt, quote.endsAt, locale) }}</dd></div>
      <div v-if="quote.expiresAt"><dt>{{ t('deals.form.validUntil') }}</dt><dd>{{ momentText(quote.expiresAt, locale) }}</dd></div>
      <div v-if="quote.terms"><dt>{{ t('deals.terms') }}</dt><dd>{{ quote.terms }}</dd></div>
      <div v-if="quote.note"><dt>{{ t('deals.form.note') }}</dt><dd>{{ quote.note }}</dd></div>
    </dl>
    <button v-if="quote.id" type="button" class="deal-btn" :disabled="busy" data-testid="offer-pdf" @click="download">{{ t('deals.pdf') }}</button>
    <p v-if="error" class="failed" role="alert">{{ error }}</p>
  </div>
</template>

<script setup>
/** One version of an offer, the same on the sending screen and in front of the client (VD-19). */
import { useI18n } from 'vue-i18n'
import { ref } from 'vue'
import { saveBlob } from '@/composables/useGuestImport'
import { getErrorMessage } from '@/services/apiError'
import { quotesService } from '@/services/quotes.service'
import { momentText } from '@/composables/useAdminNames'
import { formatMoney } from '@/utils/agencyFormat'
import { termText } from '@/utils/termText'

const props = defineProps({
  quote: { type: Object, required: true },
  /** How its PDF is asked for; behind a link it is another address. */
  read: { type: Function, default: (id, lang) => quotesService.pdf(id, lang) },
})
const busy = ref(false)
const error = ref('')

async function download() {
  busy.value = true
  error.value = ''
  try {
    saveBlob(await props.read(props.quote.id, locale.value), `${t('deals.pdfName')}-v${props.quote.version}.pdf`)
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}
const { t, locale } = useI18n()
const money = (amount) => formatMoney(amount, props.quote.currency, locale.value)
</script>

<style scoped src="./deals.css"></style>
<style scoped>
.deal-btn { justify-self: start; }
.failed { margin: 0; color: #a4312a; font-size: 14px; }
.offer-sheet { display: grid; gap: 10px; }
ul { margin: 0; padding: 0; list-style: none; }
li { display: flex; justify-content: space-between; gap: 12px; padding: 7px 0; border-top: 1px solid var(--line, #e3ded2); overflow-wrap: anywhere; }
.sum { flex: none; font-variant-numeric: tabular-nums; }
.all { font-size: 1.1em; }
dl { display: grid; gap: 8px; margin: 0; font-size: 14px; }
dt { color: var(--ink-2, #52605a); }
dd { margin: 0; white-space: pre-line; overflow-wrap: anywhere; }
</style>
