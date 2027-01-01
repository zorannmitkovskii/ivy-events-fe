<template>
  <div>
    <PageHead :title="t('vendorAgencies.title')" :subtitle="t('vendorAgencies.subtitle')" />
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="!partners && !error" class="muted">{{ t('common.loading') }}</p>
    <button v-if="!partners && error" type="button" class="btn btn-ghost btn-sm" @click="load">{{ t('directory.retry') }}</button>

    <template v-if="partners">
      <AgencyOrders />
      <section v-if="requests.length" class="card group" aria-labelledby="agencies-requests">
        <h2 id="agencies-requests">{{ t('agencyAsks.title') }}</h2>
        <ul>
          <li v-for="request in requests" :key="request.id" data-testid="agency-request">
            <div>
              <b>{{ request.service }}</b> <span class="pill slate">{{ t(`agencyAsks.state.${request.state}`) }}</span>
              <small>{{ about(request) }}</small>
              <p v-if="request.message" class="message">{{ request.message }}</p>
              <small v-if="request.dayBusy && request.open" class="busy">{{ t('agencyAsks.busy') }}</small>
              <small v-if="request.versions[0]?.price != null">{{ t('agencyAsks.yours', { price: formatMoney(request.versions[0].price, request.versions[0].currency, locale), n: request.versions[0].version }) }}</small>
              <small v-if="request.state === 'TAKEN'">{{ t('agencyAsks.takenMeans') }}</small>
            </div>
            <div v-if="request.open" class="tools"><button type="button" class="btn btn-sm" :class="request.state === 'WAITING' ? 'btn-primary' : 'btn-ghost'" data-testid="agency-request-answer" @click="answering = request">{{ t(request.versions.length ? 'agencyAsks.again' : 'agencyAsks.answer') }}</button></div>
          </li>
        </ul>
      </section>
      <section class="card group" aria-labelledby="agencies-partners">
        <h2 id="agencies-partners">{{ t('vendorAgencies.partners') }}</h2>
        <p v-if="!partners.length" class="muted">{{ t('vendorAgencies.none') }}</p>
        <ul>
          <li v-for="one in partners" :key="one.id" data-testid="partner">
            <div>
              <b>{{ one.agencyName }}</b>
              <small>{{ one.status === 'INVITED' ? t('vendorAgencies.invited', { date: momentText(one.invitedAt, locale) }) : t('vendorAgencies.since', { date: momentText(one.answeredAt, locale) }) }}</small>
              <small v-if="one.status === 'INVITED'">{{ t('vendorAgencies.means') }}</small>
            </div>
            <div class="tools">
              <template v-if="one.status === 'INVITED'">
                <button type="button" class="btn btn-primary btn-sm" :disabled="busy" data-testid="partner-accept" @click="run(() => vendorAgenciesService.answer(one.id, true))">{{ t('vendorAgencies.accept') }}</button>
                <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" data-testid="partner-decline" @click="run(() => vendorAgenciesService.answer(one.id, false))">{{ t('vendorAgencies.decline') }}</button>
              </template>
              <template v-else>
                <button type="button" class="btn btn-ghost btn-sm" data-testid="partner-prices" @click="pricing = one">{{ t('partnerPrices.open') }}</button>
                <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" data-testid="partner-end" @click="end(one)">{{ t('vendorAgencies.end') }}</button>
              </template>
            </div>
          </li>
        </ul>
      </section>
    </template>
    <AgencyRequestDialog :request="answering" @close="answering = null" @saved="requests = $event; answering = null" />
    <PartnerPricesDialog :partner="pricing" @close="pricing = null" />
  </div>
</template>

<script setup>
/** The agencies this business works with. Nothing here says what an agency wrote about it (VD-46). */
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import PageHead from '@/components/dashboard/shell/PageHead.vue'
import AgencyOrders from '@/components/vendor/job/AgencyOrders.vue'
import AgencyRequestDialog from '@/components/vendor/AgencyRequestDialog.vue'
import PartnerPricesDialog from '@/components/vendor/PartnerPricesDialog.vue'
import { dayText, momentText } from '@/composables/useAdminNames'
import { confirmDialog } from '@/composables/useConfirm'
import { getErrorMessage } from '@/services/apiError'
import { vendorAgenciesService } from '@/services/vendorAgencies.service'
import { formatMoney } from '@/utils/agencyFormat'

const { t, locale } = useI18n()
const partners = ref(null)
const pricing = ref(null)
const requests = ref([])
const answering = ref(null)
const about = (request) => [request.agencyName, request.date && dayText(request.date, locale.value), request.place, request.guests && t('agencyQuotes.guestCount', { n: request.guests }),
  request.answerBy && t('agencyQuotes.until', { date: dayText(request.answerBy, locale.value) })].filter(Boolean).join(' · ')
const error = ref('')
const busy = ref(false)

onMounted(load)

async function load() {
  error.value = ''
  try {
    const [together, asked] = await Promise.all([vendorAgenciesService.list(), vendorAgenciesService.requests()])
    requests.value = asked
    partners.value = together
  } catch (failure) {
    error.value = getErrorMessage(failure)
  }
}

async function run(action) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    partners.value = await action()
    requests.value = await vendorAgenciesService.requests()
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}

async function end(one) {
  if (await confirmDialog(t('vendorAgencies.confirmEnd', { name: one.agencyName }), { danger: true })) await run(() => vendorAgenciesService.end(one.id))
}
</script>

<style scoped>
.card { padding: 16px 18px; border: 1px solid var(--line); border-radius: 12px; background: var(--card); }
.group { margin-bottom: 14px; }
.group h2 { margin: 0 0 4px; font-size: 18px; }
.group ul { margin: 0; padding: 0; list-style: none; }
.group li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; min-height: 52px; padding: 10px 0; border-top: 1px solid var(--line); }
.group li > :first-child { flex: 1 1 240px; min-width: 0; overflow-wrap: anywhere; }
.group small { display: block; color: var(--ink-3); font-size: 14px; }
.tools { display: flex; flex-wrap: wrap; gap: 8px; }
.tools .btn { min-height: 44px; }
.message { margin: 4px 0; white-space: pre-line; }
.group .busy { color: var(--rose-ink); }
.muted { color: var(--ink-3); }
.error { color: var(--rose-ink); }
</style>
