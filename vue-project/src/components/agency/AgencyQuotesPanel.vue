<template>
  <section class="panel" aria-labelledby="agency-quotes" data-testid="agency-quotes">
    <div class="head">
      <h2 id="agency-quotes">{{ t('agencyQuotes.title') }}</h2>
      <ButtonMain v-if="vendors.length" variant="outline" type="button" data-testid="quotes-ask" @click="asking = true">{{ t('agencyQuotes.ask') }}</ButtonMain>
    </div>
    <p v-if="failed" role="alert">{{ t('vendorPrices.failed') }} <button type="button" class="link" @click="load">{{ t('directory.retry') }}</button></p>
    <p v-else-if="loaded && !vendors.length && !requests.length">{{ t('agencyQuotes.noVendors') }}
      <router-link :to="{ name: 'agency.vendors', params: { lang: locale } }">{{ t('vendorPrices.taken.toPrices') }}</router-link>
    </p>
    <p v-else-if="loaded && !requests.length">{{ t('agencyQuotes.none') }}</p>
    <p v-if="problem" class="err" role="alert">{{ problem }}</p>

    <article v-for="request in requests" :key="request.id" class="request" data-testid="quote-request">
      <div class="head">
        <div>
          <h3>{{ request.service }}</h3>
          <p class="about">{{ about(request) }}</p>
        </div>
        <button type="button" class="link" :disabled="busy" :aria-label="`${t('common.delete')}: ${request.service}`" @click="remove(request)">{{ t('common.delete') }}</button>
      </div>
      <table>
        <thead><tr><th>{{ t('agencyQuotes.vendor') }}</th><th>{{ t('vendorPrices.price') }}</th><th>{{ t('agencyQuotes.includes') }}</th><th>{{ t('vendorPrices.until') }}</th><th><span class="sr">{{ t('agencyQuotes.answer') }}</span></th></tr></thead>
        <tbody>
          <tr v-for="quote in request.quotes" :key="quote.id" :class="{ chosen: quote.favourite }" data-testid="quote-row">
            <td><b>{{ quote.vendorName }}</b><small v-if="quote.favourite" class="tag">{{ t('agencyQuotes.favourite') }}</small><small v-if="quote.onIvy">{{ t('agencyQuotes.answersOnIvy') }}<template v-if="quote.version > 1">, {{ t('agencyQuotes.version', { n: quote.version }) }}</template></small><small v-if="quote.refused">{{ t('agencyQuotes.refused') }}</small><small v-if="quote.available != null">{{ t(quote.available ? 'agencyQuotes.free' : 'agencyQuotes.notFree') }}</small><small v-if="quote.note" class="lines">{{ quote.note }}</small>
              <details v-if="quote.versions?.length > 1" data-testid="quote-versions"><summary>{{ t('agencyQuotes.earlier') }}</summary><small v-for="one in quote.versions.slice(1)" :key="one.version" class="lines">{{ t('agencyQuotes.version', { n: one.version }) }}: {{ one.price != null ? formatMoney(one.price, one.currency, locale) : t(`agencyQuotes.state.${one.answer}`) }}{{ one.includes ? `, ${one.includes}` : '' }}</small></details></td>
            <template v-if="quote.answer === 'OFFERED'">
              <td :data-label="t('vendorPrices.price')"><b v-if="quote.price != null">{{ formatMoney(quote.price, quote.currency, locale) }}</b><template v-else>{{ t('agencyQuotes.state.OFFERED') }}</template></td>
              <td :data-label="t('agencyQuotes.includes')" class="lines">{{ quote.includes || '—' }}<small v-if="quote.terms" class="lines">{{ t('vendorPrices.cancellation') }}: {{ quote.terms }}</small></td>
              <td :data-label="t('vendorPrices.until')">{{ quote.validUntil ? dayText(quote.validUntil, locale) : '—' }}<strong v-if="quote.expired" class="expired">{{ t('vendorPrices.state.EXPIRED') }}</strong></td>
            </template>
            <td v-else colspan="3">{{ t(`agencyQuotes.state.${quote.answer || 'WAITING'}`) }}</td>
            <td class="do">
              <button v-if="mayChange && !quote.onIvy" type="button" class="link" :disabled="busy" :aria-label="t('agencyQuotes.answerOf', { name: quote.vendorName })" @click="open(request, quote)">{{ t(quote.answer ? 'ownVendors.edit' : 'agencyQuotes.enter') }}</button>
              <button v-if="mayChange && quote.answer === 'OFFERED' && !quote.expired" type="button" class="link" :disabled="busy" :aria-label="`${t('agencyQuotes.agree')}: ${quote.vendorName}`" @click="agree(request, quote)">{{ t('agencyQuotes.agree') }}</button>
              <button v-if="quote.answer === 'OFFERED'" type="button" class="link" :disabled="busy" :aria-pressed="quote.favourite" @click="favourite(request, quote)">{{ t(quote.favourite ? 'agencyQuotes.unfavourite' : 'agencyQuotes.choose') }}</button>
              <button v-if="mayChange && quote.onIvy && quote.answer === 'OFFERED' && !quote.refused" type="button" class="link" :disabled="busy" :aria-label="`${t('agencyQuotes.refuse')}: ${quote.vendorName}`" data-testid="quote-refuse" @click="refuse(request, quote)">{{ t('agencyQuotes.refuse') }}</button>
            </td>
          </tr>
        </tbody>
      </table>
      <p v-if="request.quotes.some((quote) => quote.favourite)" class="about">{{ t('agencyQuotes.notBooked') }}</p>
    </article>

    <AskQuotesDialog :open="asking" :event-id="eventId" :vendors="vendors" @close="asking = false" @asked="take" />
    <QuoteAnswerDialog :event-id="eventId" :request-id="answering?.request.id" :quote="answering?.quote" @close="answering = null" @saved="take" />
  </section>
</template>

<script setup>
/** Quotes from the agency's own vendors side by side. For its staff alone; a favourite books nothing (AG-85). */
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AskQuotesDialog from '@/components/agency/AskQuotesDialog.vue'
import QuoteAnswerDialog from '@/components/agency/QuoteAnswerDialog.vue'
import ButtonMain from '@/components/generic/ButtonMain.vue'
import { dayText } from '@/composables/useAdminNames'
import { confirmDialog } from '@/composables/useConfirm'
import { agencyVendorsService } from '@/services/agencyVendors.service'
import { getErrorMessage } from '@/services/apiError'
import { formatMoney } from '@/utils/agencyFormat'

const props = defineProps({ eventId: { type: String, required: true }, mayChange: Boolean })
const emit = defineEmits(['agreed'])
const { t, locale } = useI18n()

const requests = ref([])
const vendors = ref([])
const loaded = ref(false)
const failed = ref(false)
const busy = ref(false)
const problem = ref('')
const asking = ref(false)
const answering = ref(null)

const about = (request) => [
  request.eventDate && dayText(request.eventDate, locale.value),
  request.place,
  request.guests && t('agencyQuotes.guestCount', { n: request.guests }),
  request.answerBy && t('agencyQuotes.until', { date: dayText(request.answerBy, locale.value) }),
].filter(Boolean).join(' · ')

watch(() => props.eventId, load, { immediate: true })

async function load() {
  const id = props.eventId
  try {
    const [asked, own] = await Promise.all([agencyVendorsService.quotes(id), agencyVendorsService.list()])
    if (id !== props.eventId) return
    requests.value = asked
    vendors.value = own.filter((vendor) => !vendor.archived)
    failed.value = false
    loaded.value = true
  } catch {
    failed.value = true
  }
}

function take(list) {
  requests.value = list
  asking.value = false
  answering.value = null
}

function open(request, quote) {
  answering.value = { request, quote }
}

async function run(action) {
  if (busy.value) return
  busy.value = true
  problem.value = ''
  try {
    take(await action())
  } catch (failure) {
    problem.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}

const favourite = (request, quote) => run(() => agencyVendorsService.favouriteQuote(props.eventId, request.id, quote.id, !quote.favourite))

async function refuse(request, quote) {
  if (await confirmDialog(t('agencyQuotes.confirmRefuse', { vendor: quote.vendorName }))) await run(() => agencyVendorsService.refuseQuote(props.eventId, request.id, quote.id))
}

async function agree(request, quote) {
  if (!(await confirmDialog(t('agencyQuotes.confirmAgree', { vendor: quote.vendorName, service: request.service })))) return
  await run(async () => {
    await agencyVendorsService.take(props.eventId, { quoteId: quote.id, quoteVersion: quote.version })
    emit('agreed')
    return agencyVendorsService.quotes(props.eventId)
  })
}

async function remove(request) {
  if (await confirmDialog(t('agencyQuotes.confirmRemove', { service: request.service }), { danger: true })) {
    await run(() => agencyVendorsService.removeQuotes(props.eventId, request.id))
  }
}
</script>

<style scoped>
.panel td details { margin: 4px 0 0; padding: 0; border: 0; }
.panel td summary { min-height: 32px; padding: 6px 0; font: inherit; font-size: 14px; }
.panel { padding: 18px; border: 1px solid var(--line, #ddd); border-radius: 14px; background: var(--card); }
.panel p { margin: 4px 0 0; }
.panel a { text-decoration: underline; }
.head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; }
.head h2, .head h3 { margin: 0; font-size: 18px; }
.head h3 { font-size: 16px; }
.request { margin-top: 16px; padding-top: 14px; border-top: 1px solid var(--line, #ddd); }
.about { font-size: 14px; opacity: 0.85; }
table { width: 100%; margin-top: 10px; border-collapse: collapse; }
th, td { padding: 10px 12px 10px 0; text-align: left; vertical-align: top; border-top: 1px solid var(--line, #eee); overflow-wrap: anywhere; }
th { font-size: 14px; font-weight: 600; border-top: 0; }
td small { display: block; font-size: 14px; }
.lines { white-space: pre-line; }
.tag { font-weight: 700; }
.chosen { box-shadow: inset 4px 0 0 var(--gold, #b08a3e); }
.chosen td:first-child { padding-left: 14px; }
.expired { display: block; color: var(--rose-ink, #a4312a); font-size: 14px; }
.err { color: var(--rose-ink, #a4312a); font-weight: 600; }
.do { text-align: right; padding-right: 0; }
.do .link + .link { margin-left: 14px; }
.link { min-height: 44px; padding: 0; border: 0; background: none; color: inherit; font: inherit; font-size: 14px; font-weight: 600; text-decoration: underline; cursor: pointer; }
.do .link { min-height: 28px; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
@media (max-width: 760px) {
  table, tbody, tr, td { display: block; }
  thead { display: none; }
  tr { padding: 10px 0; border-top: 1px solid var(--line, #ddd); }
  .chosen { padding-left: 14px; }
  .chosen td:first-child { padding-left: 0; }
  td { padding: 3px 0; border: 0; }
  td[data-label]::before { content: attr(data-label) ': '; opacity: 0.85; }
  .do { text-align: left; }
  .do .link { min-height: 44px; }
}
</style>
