<template>
  <main class="sheet">
    <p v-if="state === 'loading'" role="status">{{ t('common.loading') }}</p>
    <section v-else-if="state !== 'ready'" class="paper" role="alert">
      <h1>{{ t(state === 'unknown' ? 'payLink.page.unknown' : 'workOrder.failed') }}</h1>
      <button v-if="state === 'failed'" type="button" class="main" @click="load">{{ t('directory.retry') }}</button>
    </section>
    <article v-else class="paper">
      <p class="from">{{ offer.agency }}</p>
      <h1>{{ offer.event }}</h1>
      <section v-if="offer.status !== 'OPEN'" role="status" :data-testid="`pay-link-${offer.status}`">
        <h2>{{ t(`payLink.page.${offer.status}`) }}</h2>
        <p>{{ t(`payLink.page.${offer.status}_HINT`) }}</p>
      </section>
      <template v-else>
        <p v-if="returned" class="changed" role="alert" data-testid="pay-link-not-paid">{{ t('payLink.page.notPaid') }}</p>
        <dl>
          <div v-for="(item, at) in offer.items" :key="at" class="line"><dt>{{ item.name[locale] || item.name.mk }}</dt><dd>{{ money(item.price) }}</dd></div>
          <div class="line sum"><dt>{{ t('payLink.page.total') }}</dt><dd data-testid="pay-link-total">{{ money(offer.amount) }}</dd></div>
        </dl>
        <form @submit.prevent="pay">
          <label>{{ t('payLink.page.name') }}<input v-model.trim="client.name" required maxlength="120" autocomplete="name" data-testid="pay-name" /></label>
          <label>{{ t('payLink.page.email') }}<input v-model.trim="client.email" type="email" required maxlength="200" autocomplete="email" data-testid="pay-email" /></label>
          <label class="check"><input v-model="firm" type="checkbox" data-testid="pay-firm" /> {{ t('payLink.page.firm') }}</label>
          <template v-if="firm">
            <label>{{ t('payLink.page.company') }}<input v-model.trim="client.company" required maxlength="200" autocomplete="organization" data-testid="pay-company" /></label>
            <label>{{ t('vendorPlan.taxId') }}<input v-model.trim="client.taxId" required inputmode="numeric" pattern="[0-9]{13}" :title="t('payLink.page.taxIdHint')" data-testid="pay-tax" /></label>
            <label>{{ t('payLink.page.address') }}<input v-model.trim="client.address" required maxlength="200" autocomplete="street-address" data-testid="pay-address" /></label>
            <label>{{ t('payLink.page.city') }}<input v-model.trim="client.city" required maxlength="100" autocomplete="address-level2" data-testid="pay-city" /></label>
            <label class="check"><input v-model="client.vatPayer" type="checkbox" /> {{ t('payLink.page.vatPayer') }}</label>
          </template>
          <p v-if="problem" class="err" role="alert">{{ problem }}</p>
          <button type="submit" class="main" :disabled="busy" data-testid="pay-link-pay">{{ t('payLink.page.pay', { amount: money(offer.amount) }) }}</button>
        </form>
        <p class="small">{{ t('payLink.page.bank') }} {{ t('payLink.page.until', { day: dayText(offer.expiresAt, locale) }) }}</p>
      </template>
    </article>
  </main>
</template>

<script setup>
/** What an agency's client sees on the link for paying: the event, the regular price and their own details (AG-26). */
import { onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { dayText } from '@/composables/useAdminNames'
import { getErrorMessage } from '@/services/apiError'
import { paymentLinkService, rememberPayLink } from '@/services/paymentLink.service'
import { planMoney } from '@/utils/planMoney'
import { redirectToCpay } from '@/utils/redirectToCpay'

const { t, locale } = useI18n()
const route = useRoute()
const token = String(route.params.token)
/** Back from the bank: the same page then says what became of the money. */
const returned = route.query.back === '1'
const state = ref('loading')
const offer = ref(null)
const firm = ref(false)
const busy = ref(false)
const problem = ref('')
const client = reactive({ name: '', email: '', company: '', taxId: '', address: '', city: '', vatPayer: false })
const money = (amount) => `${planMoney(amount)} ${offer.value.currency === 'MKD' ? t('vendorPlan.den') : offer.value.currency}`
let again = 0

async function load() {
  clearTimeout(again)
  try {
    offer.value = await paymentLinkService.read(token)
    state.value = 'ready'
    if (offer.value.status === 'PAYING') again = setTimeout(load, 5000)
  } catch (failure) {
    state.value = (failure?.status ?? failure?.response?.status) === 404 ? 'unknown' : 'failed'
  }
}

async function pay() {
  if (busy.value) return
  busy.value = true
  problem.value = ''
  try {
    const firms = firm.value ? {} : { company: '', taxId: '', address: '', city: '', vatPayer: false }
    const { paymentUrl, fields } = await paymentLinkService.pay(token, { ...client, ...firms, amount: offer.value.amount })
    rememberPayLink(fields?.Details2, token)
    redirectToCpay(paymentUrl, fields)
  } catch (failure) {
    const code = failure?.errorCode
    problem.value = code === 'CONFLICT_PRICE_CHANGED' ? t('payLink.page.priceChanged')
      : code === 'BR_EVENT_NOT_READY_TO_PUBLISH' ? t('payLink.page.notReady') : getErrorMessage(failure)
    busy.value = false
    await load()
  }
}

onMounted(load)
onBeforeUnmount(() => clearTimeout(again))
</script>

<style scoped>
.sheet { min-height: 100vh; padding: 24px 16px 48px; background: #f6f3ec; color: #22302a; font-size: 16px; line-height: 1.5; }
.paper { max-width: 520px; margin: 0 auto; padding: 28px 24px; border-radius: 16px; background: #fff; overflow-wrap: anywhere; }
h1 { margin: 0 0 4px; font-size: 24px; line-height: 1.25; }
h2 { margin: 20px 0 4px; font-size: 18px; }
p { margin: 0 0 8px; }
.from { font-weight: 600; }
dl { margin: 16px 0 0; }
.line { display: flex; justify-content: space-between; gap: 16px; padding: 10px 0; border-top: 1px solid #e3ded2; }
dd { margin: 0; font-weight: 600; white-space: nowrap; }
.sum { font-size: 20px; }
form { display: grid; gap: 14px; margin-top: 8px; padding-top: 16px; border-top: 1px solid #e3ded2; }
label { display: grid; gap: 6px; font-weight: 600; }
input:not([type='checkbox']) { box-sizing: border-box; width: 100%; min-height: 48px; padding: 0 14px; border: 1px solid #b9bfb7; border-radius: 10px; background: #fff; color: inherit; font: inherit; font-weight: 400; }
.check { display: flex; align-items: center; gap: 10px; min-height: 44px; font-weight: 400; }
.check input { width: 20px; height: 20px; }
.main { width: 100%; min-height: 48px; border: 0; border-radius: 999px; background: #245c3f; color: #fff; font: inherit; font-weight: 700; cursor: pointer; }
.main:disabled { opacity: 0.6; }
.changed { margin-top: 12px; padding: 12px 14px; border-radius: 10px; background: #fbeedd; color: #6b3f0b; font-weight: 600; }
.err { margin: 0; color: #a4312a; font-weight: 600; }
.small { margin: 14px 0 0; font-size: 14px; color: #52605a; }
</style>
