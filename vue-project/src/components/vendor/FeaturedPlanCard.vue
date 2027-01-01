<template>
  <section v-if="shown" class="card featured" data-testid="featured-card">
    <div class="head">
      <div>
        <h3>{{ t('vendorPlan.featured.title') }}</h3>
        <p class="lede">{{ t('vendorPlan.featured.intro') }}</p>
      </div>
      <span v-if="view.onSale && view.city && !view.place" class="count" data-testid="featured-free">
        {{ t('vendorPlan.featured.free', { free: view.free, places: view.places }) }}
      </span>
    </div>

    <p v-if="view.onSale && !view.city" class="note warn" data-testid="featured-no-city">
      {{ t('vendorPlan.featured.noCity') }}
      <router-link :to="{ name: 'vendor.profile' }">{{ t('vendorPlan.featured.toProfile') }}</router-link>
    </p>
    <p v-else-if="view.city" class="muted small">{{ typeName }} · {{ view.city }}</p>

    <p v-if="stateText" class="state" :class="{ warn: view.place?.status === 'HELD' }" data-testid="featured-state">{{ stateText }}</p>
    <p v-if="view.place?.inOldGroup" class="note" data-testid="featured-old-city">
      {{ t('vendorPlan.featured.oldCity', { old: view.place.city, city: view.city }) }}
    </p>

    <template v-if="view.canBuy">
      <p v-if="difference" class="price-line" data-testid="featured-difference">
        <b>{{ money(difference.price) }} {{ t('vendorPlan.den') }}</b>
        {{ t('vendorPlan.featured.difference', { date: day(difference.until) }) }}
      </p>
      <div v-else class="periods" role="radiogroup" :aria-label="t('vendorPlan.choose')">
        <label v-for="price in view.prices" :key="price.period" class="period" :class="{ on: chosen === price }">
          <input v-model="period" type="radio" name="featured-period" :value="price.period" />
          <span class="name">
            {{ t(`vendorPlan.period.${price.period}`) }}
            <small>{{ t('vendorPlan.featured.until', { date: day(price.until) }) }}</small>
          </span>
          <span class="amount" :data-testid="`featured-price-${price.period}`">{{ money(price.price) }} {{ t('vendorPlan.den') }}</span>
        </label>
      </div>
      <p v-if="withDifference" class="note">{{ t('vendorPlan.featured.withDifference') }}</p>
      <p v-if="view.prices[0]?.discountPct" class="note">{{ t('vendorPlan.featured.founder', { pct: view.prices[0].discountPct }) }}</p>
      <p class="note">{{ t('vendorPlan.vatIncluded') }}</p>
      <p v-if="!billingReady" class="note warn">{{ t('vendorPlan.billingFirst') }}</p>
      <div class="actions">
        <button type="button" class="btn btn-primary" :disabled="busy || !chosen || !billingReady"
                data-testid="featured-card-pay" @click="pay('CARD')">{{ t('vendorPlan.payCard') }}</button>
        <button v-if="byInvoice" type="button" class="btn btn-ghost" :disabled="busy || !chosen || !billingReady"
                data-testid="featured-bank-pay" @click="pay('BANK')">{{ t('vendorPlan.payBank') }}</button>
      </div>
      <p v-if="!view.place" class="note">{{ t('vendorPlan.featured.holdNote') }}</p>
    </template>

    <div v-if="view.canJoin || (view.waiting && !view.waiting.paid)" class="actions">
      <button v-if="view.canJoin" type="button" class="btn btn-primary" :disabled="busy"
              data-testid="featured-join" @click="list('join')">{{ t('vendorPlan.featured.join') }}</button>
      <button v-else type="button" class="btn btn-ghost" :disabled="busy"
              data-testid="featured-leave" @click="list('leave')">{{ t('vendorPlan.featured.leave') }}</button>
    </div>

    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <BankTransferDetails v-if="transfer" :transfer="transfer" :amount="money(transfer.amount)"
                         text-key="vendorPlan.featured.bankText" />
  </section>
</template>

<script setup>
/**
 * TD-13 §5: being featured, in the portal. The free places for the vendor's
 * trade and city, the price the server gives, card or bank transfer, or the
 * list when all three are taken. Not shown before the sale opens.
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import BankTransferDetails from '@/components/vendor/BankTransferDetails.vue'
import { unwrapPlan, vendorPlanService } from '@/services/vendorPlan.service'
import { planMoney as money } from '@/utils/planMoney'
import { getErrorMessage } from '@/services/apiError'
import { redirectToCpay } from '@/utils/redirectToCpay'
import { skopjeDate } from '@/utils/skopjeDay'

/** byInvoice: whether Ivy has an account a firm can pay to. */
defineProps({ billingReady: { type: Boolean, default: false }, byInvoice: { type: Boolean, default: false } })
const emit = defineEmits(['changed'])

const { t, te, locale } = useI18n()
const view = ref(null)
const period = ref('MONTH')
const busy = ref(false)
const error = ref('')
const transfer = ref(null)
const now = ref(Date.now())
let clock = null

const shown = computed(() => !!view.value && (view.value.onSale || !!view.value.place))
const typeName = computed(() => {
  const key = `vendorType.${view.value?.type}`
  return te(key) ? t(key) : (view.value?.type ?? '')
})
/** Paid BASIC with time left: one amount, whatever the period. */
const difference = computed(() => view.value?.prices?.find((p) => p.kind === 'DIFFERENCE') ?? null)
const withDifference = computed(() => view.value?.prices?.some((p) => p.kind === 'DIFFERENCE_AND_TERM'))
const chosen = computed(() => difference.value
  ?? view.value?.prices?.find((p) => p.period === period.value) ?? view.value?.prices?.[0] ?? null)

const stateText = computed(() => {
  const { place, waiting, canJoin } = view.value ?? {}
  if (place?.status === 'ACTIVE') return t('vendorPlan.featured.state.ACTIVE', { date: day(place.endsAt), city: place.city })
  if (place) {
    return t(`vendorPlan.featured.state.${place.holdReason}`, {
      date: skopjeDate(place.holdUntil, locale.value, true), left: left(place.holdUntil),
    })
  }
  if (waiting?.paid) return t('vendorPlan.featured.state.PAID_WAITING')
  if (waiting) return t('vendorPlan.featured.state.WAITING', { n: waiting.position })
  if (canJoin) return t('vendorPlan.featured.state.FULL')
  return ''
})

function day(iso) {
  return skopjeDate(iso, locale.value)
}

function left(iso) {
  const minutes = Math.max(0, Math.floor((new Date(iso).getTime() - now.value) / 60000))
  return minutes >= 60 ? t('vendorPlan.featured.hoursLeft', { n: Math.floor(minutes / 60) })
    : t('vendorPlan.featured.minutesLeft', { n: minutes })
}

async function load() {
  try {
    view.value = unwrapPlan(await vendorPlanService.featured()) ?? null
  } catch {
    // The plan itself still shows; without this the card is simply not there.
    view.value = null
  }
}

async function pay(method) {
  if (!chosen.value) return
  busy.value = true
  error.value = ''
  transfer.value = null
  try {
    const result = unwrapPlan(await vendorPlanService.checkout({
      plan: 'FEATURED', period: chosen.value.period, method, amount: chosen.value.price,
    }))
    if (method === 'CARD' && result?.redirect) {
      redirectToCpay(result.redirect.paymentUrl, result.redirect.fields)
      return
    }
    transfer.value = result
    emit('changed')
    await load()
  } catch (e) {
    error.value = getErrorMessage(e)
    // Somebody took the place, or the price moved: show how it is now.
    if (['FEATURED_FULL', 'CONFLICT_PRICE_CHANGED'].includes(e?.errorCode)) await load()
  } finally {
    busy.value = false
  }
}

async function list(what) {
  busy.value = true
  error.value = ''
  try {
    view.value = unwrapPlan(await (what === 'join' ? vendorPlanService.joinFeatured() : vendorPlanService.leaveFeatured()))
  } catch (e) {
    error.value = getErrorMessage(e)
    await load()
  } finally {
    busy.value = false
  }
}

onMounted(() => {
  load()
  clock = setInterval(() => { now.value = Date.now() }, 30000)
})
onBeforeUnmount(() => clearInterval(clock))
</script>

<style scoped src="../agency/agency-panels.css"></style>

<style scoped>
.head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; gap: 12px; }
.card h3 { margin: 0 0 4px; font-size: 19px; }
.count { padding: 4px 10px; border-radius: 999px; background: #f5ecd7; color: #7a5a12; font-size: 13px; font-weight: 600; }
.state { margin: 10px 0; font-weight: 600; }
.price-line { margin: 10px 0; }
.price-line b { font-size: 19px; }
.periods { display: grid; gap: 8px; margin: 10px 0; }
.period {
  display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 10px; align-items: center;
  padding: 12px 14px; border: 1px solid var(--line); border-radius: 10px; cursor: pointer;
}
.period.on { border-color: var(--forest, #1E3D30); background: var(--mist-2); }
.period small { display: block; color: var(--muted, #6b7280); font-size: 12.5px; }
.period .amount { font-weight: 700; white-space: nowrap; }
.actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
.note { font-size: 13px; color: var(--muted, #6b7280); margin: 6px 0; }
.warn { color: #b45309; }
.muted { color: var(--muted, #6b7280); }
.small { font-size: 13px; }
.error { color: #b00020; }
</style>
