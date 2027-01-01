<template>
  <div class="vendor-plan" data-testid="vendor-plan">
    <PageHead :title="t('vendorPlan.title')" :subtitle="t('vendorPlan.subtitle')" />

    <p v-if="loading && !plan" class="muted">{{ t('vendorPlan.loading') }}</p>
    <p v-else-if="!plan" class="muted" data-testid="plan-none">{{ t('vendorPlan.none') }}</p>

    <template v-else>
      <div class="two-col">
        <section class="card status-card" :class="`status-${(plan.status || 'NONE').toLowerCase()}`">
          <div class="head">
            <div>
              <h3>{{ t('vendorPlan.basic') }}</h3>
              <p class="status" data-testid="plan-status">{{ statusText }}</p>
            </div>
            <span v-if="plan.founder" class="founder-badge" data-testid="plan-founder">★ {{ t('vendorPlan.founder') }}</span>
          </div>
          <p v-if="plan.founder" class="lede">{{ t('vendorPlan.founderText') }}</p>
        </section>

        <section class="card">
          <h3>{{ t('vendorPlan.choose') }}</h3>
          <div class="periods" role="radiogroup">
            <label v-for="price in prices" :key="price.period" class="period" :class="{ on: period === price.period }">
              <input v-model="period" type="radio" name="period" :value="price.period" />
              <span class="name">{{ t(`vendorPlan.period.${price.period}`) }}<small v-if="price.period === 'YEAR'">{{ t('agencyPlan.yearNote') }}</small></span>
              <span class="amount" :data-testid="`price-${price.period}`">
                {{ money(price.price) }} {{ t('vendorPlan.den') }}
                <s v-if="price.discountPct" class="was">{{ money(price.basePrice) }}</s>
              </span>
              <span v-if="price.discountPct" class="off">−{{ price.discountPct }}%</span>
            </label>
          </div>
          <p class="note">{{ t('vendorPlan.vatIncluded') }}</p>

          <p v-if="!plan.billing" class="note warn" data-testid="billing-needed">{{ t('vendorPlan.billingFirst') }}</p>
          <PaidActivating v-if="plan.activating" :reference="plan.activating" />
          <div v-else class="actions">
            <button type="button" class="btn btn-primary" :disabled="busy || !chosen || !plan.billing"
                    data-testid="pay-card" @click="pay('CARD')">{{ t('vendorPlan.payCard') }}</button>
            <button v-if="plan.bank" type="button" class="btn btn-ghost" :disabled="busy || !chosen || !plan.billing"
                    data-testid="pay-bank" @click="pay('BANK')">{{ t('vendorPlan.payBank') }}</button>
          </div>
          <p v-if="error" class="error" role="alert">{{ error }}</p>

          <BankTransferDetails v-if="transfer" :transfer="transfer" :amount="money(transfer.amount)" />
        </section>
      </div>

      <VendorRights />

      <FeaturedPlanCard :billing-ready="!!plan.billing" :by-invoice="!!plan.bank" @changed="load({ force: true })" />

      <section class="card">
        <div class="head">
          <div>
            <h3>{{ t('vendorPlan.company') }}</h3>
            <p class="lede">{{ t('vendorPlan.companyHint') }}</p>
          </div>
        </div>
        <form class="billing" data-testid="billing-form" @submit.prevent="saveBilling">
          <label class="field"><span>{{ t('vendorPlan.companyName') }} *</span><input v-model.trim="billing.companyName" required maxlength="200" /></label>
          <label class="field">
            <span>{{ t('vendorPlan.taxId') }} *</span>
            <input v-model.trim="billing.taxId" required inputmode="numeric" pattern="\d{13}" maxlength="13" />
            <small v-if="fieldErrors.taxId" class="error">{{ t('vendorPlan.taxIdInvalid') }}</small>
          </label>
          <label class="field"><span>{{ t('vendorPlan.address') }} *</span><input v-model.trim="billing.address" required maxlength="300" /></label>
          <label class="field"><span>{{ t('vendorPlan.city') }} *</span><input v-model.trim="billing.city" required maxlength="120" /></label>
          <label class="check span2"><input v-model="billing.vatPayer" type="checkbox" /> {{ t('vendorPlan.vatPayer') }}</label>
          <div class="span2 form-actions">
            <span v-if="saved" class="ok">{{ t('vendorPlan.saved') }}</span>
            <button type="submit" class="btn btn-primary btn-sm" :disabled="busy">{{ t('vendorPlan.saveCompany') }}</button>
          </div>
        </form>
      </section>

      <section class="card">
        <h3>{{ t('vendorPlan.history') }}</h3>
        <p v-if="!plan.history?.length && !plan.documents?.length" class="muted">{{ t('vendorPlan.noHistory') }}</p>
        <ul v-if="plan.history?.length" class="lines" data-testid="plan-history">
          <li v-for="term in plan.history" :key="term.id" class="line">
            <span>{{ day(term.startsAt) }} – {{ day(term.endsAt) }}</span>
            <span><template v-if="term.plan === 'FEATURED'">{{ t('vendorPlan.featured.title') }} · </template>{{ t(`vendorPlan.source.${term.source}`) }}<template v-if="term.period"> · {{ t(`vendorPlan.period.${term.period}`) }}</template></span>
            <span class="amount">{{ money(term.price) }} {{ t('vendorPlan.den') }}</span>
          </li>
        </ul>
        <h4 v-if="plan.documents?.length">{{ t('vendorPlan.documents') }}</h4>
        <p v-if="plan.documents?.length && !plan.invoicesAreReal" class="note">{{ t('vendorPlan.invoiceLater') }}</p>
        <ul v-if="plan.documents?.length" class="lines" data-testid="plan-documents">
          <li v-for="doc in plan.documents" :key="doc.paymentId" class="line">
            <span>{{ doc.reference }}</span>
            <span>{{ t(`vendorPlan.method.${doc.provider}`) }} · {{ t(`vendorPlan.paymentStatus.${doc.status}`) }}</span>
            <span class="amount">{{ money(doc.amount) }} {{ t('vendorPlan.den') }}</span>
            <span class="docs">
              <button v-if="doc.hasProforma" type="button" class="btn btn-ghost btn-sm" @click="download(doc, 'proforma')">{{ t('vendorPlan.proforma') }}</button>
              <button v-if="doc.hasInvoice" type="button" class="btn btn-ghost btn-sm" @click="download(doc, 'invoice')">{{ t('vendorPlan.invoice') }}</button>
            </span>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>

<script setup>
/**
 * TD-12 §5: "Plan and payment" in the vendor portal. The status and its date,
 * the founder badge, a month or a year at the price the server gives, card or
 * bank transfer, the company details the invoice needs (asked before the first
 * payment), and the history with its invoices and pro-formas.
 */
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BankTransferDetails from '@/components/vendor/BankTransferDetails.vue'
import FeaturedPlanCard from '@/components/vendor/FeaturedPlanCard.vue'
import PageHead from '@/components/dashboard/shell/PageHead.vue'
import VendorRights from '@/components/vendor/VendorRights.vue'
import { unwrapPlan, vendorPlanService } from '@/services/vendorPlan.service'
import { useVendorPlan } from '@/composables/useVendorPlan'
import { getErrorMessage } from '@/services/apiError'
import { planMoney as money } from '@/utils/planMoney'
import PaidActivating from '@/components/payment/PaidActivating.vue'
import { redirectToCpay } from '@/utils/redirectToCpay'

const { t, locale } = useI18n()
const { plan, loading, load } = useVendorPlan()

const period = ref('YEAR')
const busy = ref(false)
const error = ref('')
const saved = ref(false)
const transfer = ref(null)
const fieldErrors = ref({})
const billing = reactive({ companyName: '', taxId: '', address: '', city: '', vatPayer: false })

const prices = computed(() => (plan.value?.prices ?? []).filter((p) => p.plan === 'BASIC'))
const chosen = computed(() => prices.value.find((p) => p.period === period.value) ?? null)

const statusText = computed(() => {
  const p = plan.value
  if (!p?.status) return t('vendorPlan.status.NONE')
  if (p.status === 'GRACE') return t('vendorPlan.status.GRACE', { date: day(p.graceEndsAt) })
  return t(`vendorPlan.status.${p.status}`, { date: day(p.paidUntil) })
})

watch(plan, (p) => {
  if (p?.billing) Object.assign(billing, p.billing)
}, { immediate: true })

onMounted(() => load({ force: true }))

const LOCALES = { mk: 'mk-MK', sq: 'sq-AL', en: 'en-GB' }

function day(iso) {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString(LOCALES[locale.value] || 'mk-MK', {
    day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Europe/Skopje',
  })
}

async function saveBilling() {
  busy.value = true
  error.value = ''
  saved.value = false
  fieldErrors.value = {}
  try {
    await vendorPlanService.saveBilling({ ...billing })
    saved.value = true
    await load({ force: true })
  } catch (e) {
    fieldErrors.value = e?.validationErrors ?? {}
    error.value = getErrorMessage(e)
  } finally {
    busy.value = false
  }
}

async function pay(method) {
  if (!chosen.value) return
  busy.value = true
  error.value = ''
  transfer.value = null
  try {
    const result = unwrapPlan(await vendorPlanService.checkout({
      plan: 'BASIC', period: chosen.value.period, method, amount: chosen.value.price,
    }))
    if (method === 'CARD' && result?.redirect) {
      redirectToCpay(result.redirect.paymentUrl, result.redirect.fields)
      return
    }
    transfer.value = result
    await load({ force: true })
  } catch (e) {
    // The price changed under the page: show the new one before anything is paid.
    if (['CONFLICT_PRICE_CHANGED', 'CONFLICT_PAYMENT_IN_PROGRESS'].includes(e?.errorCode)) await load({ force: true })
    if (plan.value?.activating) return
    error.value = getErrorMessage(e)
  } finally {
    busy.value = false
  }
}

async function download(doc, kind) {
  try {
    await vendorPlanService.download(doc.paymentId, kind)
  } catch (e) {
    error.value = getErrorMessage(e)
  }
}
</script>

<style scoped src="../../components/agency/agency-panels.css"></style>

<style scoped>
.vendor-plan { display: grid; gap: 16px; }
.two-col {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(300px, 1fr);
  gap: 16px;
  align-items: start;
}
.head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
.card h3 { margin: 0 0 4px; font-size: 19px; }
.status { margin: 4px 0 0; font-weight: 600; }
.status-grace .status { color: #b45309; }
.status-hidden .status { color: #b00020; }
.founder-badge {
  display: inline-flex; align-items: center; gap: 4px; padding: 4px 10px;
  border-radius: 999px; background: #f5ecd7; color: #7a5a12; font-size: 13px; font-weight: 600;
  white-space: nowrap;
}
.periods { display: grid; gap: 8px; margin: 10px 0; }
.period {
  display: grid; grid-template-columns: auto 1fr auto auto; gap: 10px; align-items: center;
  padding: 12px 14px; border: 1px solid var(--line); border-radius: 10px; cursor: pointer;
}
.period.on { border-color: var(--forest, #1E3D30); background: var(--mist-2); }
.period .name small { display: block; color: var(--muted, #6b7280); font-size: 12.5px; }
.period .amount { font-weight: 700; }
.period .was { margin-left: 6px; font-weight: 400; color: var(--muted, #6b7280); }
.period .off { font-size: 12px; color: #7a5a12; font-weight: 600; }
.actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
.note { font-size: 13px; color: var(--muted, #6b7280); margin: 6px 0; }
.note.warn { color: #b45309; }
.error { color: #b00020; }
.ok { color: #1E3D30; font-weight: 600; }
.billing { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-top: 12px; }
.field { display: grid; gap: 4px; }
.check { display: flex; gap: 8px; align-items: center; }
.span2 { grid-column: 1 / -1; }
.form-actions { display: flex; justify-content: flex-end; align-items: center; gap: 12px; }
.lines { list-style: none; margin: 8px 0 0; padding: 0; }
.line {
  display: grid; grid-template-columns: 1.2fr 1.2fr auto auto; gap: 12px; align-items: center;
  padding: 10px 0; border-top: 1px solid var(--line);
}
.line .amount { font-weight: 600; }
.docs { display: flex; gap: 6px; }
.muted { color: var(--muted, #6b7280); }

@media (max-width: 760px) {
  .two-col, .billing { grid-template-columns: 1fr; }
  .line { grid-template-columns: 1fr; gap: 4px; }
}
</style>
