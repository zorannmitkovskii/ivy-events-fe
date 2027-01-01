<template>
  <div v-if="view" class="billing" data-testid="agency-billing">
    <p v-if="view.withoutEnd" class="hint">{{ t('agencyPlan.withoutEnd') }}</p>
    <PaidActivating v-else-if="view.activating" :reference="view.activating" />
    <p v-else-if="!view.prices" class="hint" data-testid="agency-not-sold">{{ t('agencyPlan.notSold') }}</p>
    <template v-else>
      <h3>{{ t(paid ? 'agencyPlan.renew' : 'agencyPlan.buy') }}</h3>
      <div class="periods" role="radiogroup" :aria-label="t('vendorPlan.choose')">
        <label v-for="key in PERIODS" :key="key" class="period" :class="{ on: period === key }">
          <input v-model="period" type="radio" name="agency-period" :value="key" />
          <span>{{ t(`vendorPlan.period.${key}`) }}<small v-if="key === 'YEAR'">{{ t('agencyPlan.yearNote') }}</small></span>
          <b :data-testid="`agency-price-${key}`">{{ planMoney(priceOf(key)) }} {{ t('vendorPlan.den') }}</b>
        </label>
      </div>
      <p v-if="paid" class="hint">{{ t('agencyPlan.renewNote', { date: formatDay(view.paidUntil, locale) }) }}</p>

      <p v-if="view.buyer" class="hint">{{ t('agencyProfile.order.title') }}: <b>{{ view.buyer.companyName }}</b>, {{ t('vendorPlan.taxId') }} {{ view.buyer.taxId }}</p>
      <p v-else class="hint warn" data-testid="agency-no-buyer">
        {{ t(isOwner ? 'agencyProfile.order.missing' : 'agencyProfile.order.missingMember') }}
        <button v-if="isOwner" type="button" class="link" @click="$emit('fill')">{{ t('agencyProfile.order.fill') }}</button>
      </p>

      <div class="actions">
        <button type="button" class="btn btn-primary" :disabled="busy || !view.buyer" data-testid="agency-pay-card" @click="pay('CARD')">{{ t('vendorPlan.payCard') }}</button>
        <button v-if="view.bank" type="button" class="btn btn-ghost" :disabled="busy || !view.buyer" data-testid="agency-pay-invoice" @click="pay('INVOICE')">{{ t('vendorPlan.payBank') }}</button>
      </div>
    </template>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <BankTransferDetails v-if="transfer" :transfer="transfer" :amount="planMoney(transfer.amount)" text-key="agencyPlan.bankText" />

    <template v-if="view.documents.length">
      <h3>{{ t('agencyPlan.payments') }}</h3>
      <ul class="papers" data-testid="agency-documents">
        <li v-for="doc in view.documents" :key="doc.paymentId">
          <span><b>{{ doc.what }}</b><small>{{ doc.invoiceNumber || doc.reference }} · {{ t(`vendorPlan.method.${doc.provider}`) }} · {{ t(`vendorPlan.paymentStatus.${doc.status}`) }}</small></span>
          <b class="sum">{{ planMoney(doc.amount) }} {{ t('vendorPlan.den') }}</b>
          <span class="files">
            <button v-if="doc.hasProforma" type="button" class="btn btn-ghost btn-sm" @click="download(doc, 'proforma')">{{ t('vendorPlan.proforma') }}</button>
            <button v-if="doc.hasInvoice" type="button" class="btn btn-ghost btn-sm" @click="download(doc, 'invoice')">{{ t('vendorPlan.invoice') }}</button>
            <button v-if="doc.hasCreditNote" type="button" class="btn btn-ghost btn-sm" @click="download(doc, 'credit')">{{ t('agencyPlan.creditNote') }}</button>
          </span>
        </li>
      </ul>
    </template>
  </div>
  <p v-else-if="refused" class="hint" data-testid="agency-billing-refused">{{ t('agencyPlan.ownerPays') }}</p>
  <p v-else-if="error" class="error" role="alert">{{ error }}</p>
</template>

<script setup>
/**
 * Paying for the agency's own plan (AG-20): a month, or a year for the price of
 * ten, by card or by invoice. The plan starts when the money is in; what was
 * paid and its PDFs are listed below.
 */
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import PaidActivating from '@/components/payment/PaidActivating.vue'
import BankTransferDetails from '@/components/vendor/BankTransferDetails.vue'
import { useAgencyRole } from '@/composables/useAgencyRole'
import { agencyPlanService } from '@/services/agencyPlan.service'
import { getErrorMessage } from '@/services/apiError'
import { formatDay } from '@/utils/agencyFormat.js'
import { planMoney } from '@/utils/planMoney'
import { redirectToCpay } from '@/utils/redirectToCpay'

defineEmits(['fill'])
const PERIODS = ['MONTH', 'YEAR']
const { t, locale } = useI18n()
const { isOwner } = useAgencyRole()
const view = ref(null)
const refused = ref(false)
const period = ref('YEAR')
const busy = ref(false)
const error = ref('')
const transfer = ref(null)

const paid = computed(() => Boolean(view.value?.paidUntil) && new Date(view.value.paidUntil) > new Date())
const priceOf = (key) => (key === 'YEAR' ? view.value.prices.year : view.value.prices.month)

async function load() {
  try {
    const found = await agencyPlanService.billing()
    view.value = found && typeof found === 'object' ? { ...found, documents: found.documents ?? [] } : null
  } catch (e) {
    // A member the owner did not let pay: said in words, not as a failure.
    refused.value = e?.status === 403
    if (!refused.value) error.value = getErrorMessage(e)
  }
}

async function pay(method) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  transfer.value = null
  try {
    const started = await agencyPlanService.checkout({ period: period.value, method, amount: priceOf(period.value), lang: locale.value })
    if (started?.redirect) {
      redirectToCpay(started.redirect.paymentUrl, started.redirect.fields)
      return
    }
    transfer.value = started
    await load()
  } catch (e) {
    // The price changed under the page: show the new one before anything is paid.
    if (['CONFLICT_PRICE_CHANGED', 'CONFLICT_PAYMENT_IN_PROGRESS'].includes(e?.errorCode)) await load()
    if (view.value?.activating) return
    error.value = getErrorMessage(e)
  } finally {
    busy.value = false
  }
}

async function download(doc, kind) {
  error.value = ''
  try {
    await agencyPlanService.download(doc.paymentId, kind)
  } catch (e) {
    error.value = getErrorMessage(e)
  }
}

onMounted(load)
</script>

<style scoped src="./agency-panels.css"></style>

<style scoped>
.billing { display: grid; gap: 12px; margin-top: 16px; padding-top: 16px; border-top: 1px solid var(--line); }
.billing h3, .hint { margin: 0; }
.periods { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 230px), 1fr)); gap: 10px; }
.period { display: flex; align-items: center; gap: 10px; min-height: 56px; padding: 10px 14px; border: 1px solid var(--line); border-radius: 10px; cursor: pointer; }
.period.on { border-color: var(--ivy); background: var(--mist-2); }
.period span { flex: 1; display: grid; }
.period small, .papers small { color: var(--ink-3); font-size: 12.5px; }
.period b { white-space: nowrap; }
.actions, .files { display: flex; flex-wrap: wrap; gap: 8px; }
.warn { color: #b45309; }
.link { min-height: 44px; padding: 0 4px; border: 0; background: none; color: var(--ivy); font-weight: 600; cursor: pointer; }
.papers { list-style: none; margin: 0; padding: 0; }
.papers li { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 14px; padding: 10px 0; border-top: 1px solid var(--line); }
.papers li > span:first-child { flex: 1 1 260px; display: grid; min-width: 0; overflow-wrap: anywhere; }
.sum { white-space: nowrap; }
</style>
