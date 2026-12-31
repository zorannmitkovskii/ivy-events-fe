<template>
  <div class="comparison">
    <header class="head">
      <h1>{{ t('sidebar.vendors') }}</h1>
      <p class="sub">{{ t('deals.subtitle') }}</p>
    </header>

    <template v-if="keepsVendors && onboardingStore.eventId">
      <AgencyQuotesPanel :event-id="String(onboardingStore.eventId)" :may-change="seesPrices" @agreed="agreed++" />
      <EventServicesPanel :key="agreed" :event-id="String(onboardingStore.eventId)" :may-change="seesPrices" />
    </template>

    <EventVendorContacts v-if="onboardingStore.eventId" :key="String(onboardingStore.eventId)" :event-id="String(onboardingStore.eventId)" :start-open="route?.query?.add === 'contact'" />

    <p v-if="loading" class="state">{{ t('directory.loading') }}</p>
    <!-- An agency has its own vendors above; "you have asked nobody" would deny them. -->
    <EmptyState v-else-if="!error && !deals.length && (has.vendors || !keepsVendors)" :title="t('deals.emptyTitle')" :body="has.vendors === false ? t('deals.noDirectoryBody') : t('deals.emptyBody')">
      <template #action>
        <!-- An empty directory only asks to open a vendor's profile, which is
             not what somebody planning an event came for (VS-06). -->
        <router-link v-if="has.vendors" class="deal-btn deal-btn--main as-link" :to="{ name: 'VendorDirectory', params: { lang: locale }, query: { event: onboardingStore.eventId || undefined } }">{{ t('deals.findVendors') }}</router-link>
        <router-link v-else-if="has.vendors === false" class="deal-btn deal-btn--main as-link" :to="{ name: 'dashboard.overview', params: { lang: locale } }">{{ t('deals.backToEvent') }}</router-link>
      </template>
    </EmptyState>

    <template v-if="!loading && rows.length">
      <h2 class="part">{{ t('deals.offers') }}</h2>
      <div class="scroll">
      <table class="offers">
        <thead>
          <tr>
            <th>{{ t('quotes.vendor') }}</th>
            <th>{{ t('quotes.comparable') }}</th>
            <th>{{ t('quotes.extras') }}</th>
            <th>{{ t('quotes.total') }}</th>
            <th>{{ t('quotes.deposit') }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.quoteId" :class="{ cheapest: row.quoteId === cheapestId }">
            <td>
              <span class="vendor">{{ row.vendorName }}</span>
              <span v-if="row.version > 1" class="version">{{ t('quotes.version', { n: row.version }) }}</span>
            </td>

            <!-- The number that actually compares. Shown first and emphasised
                 because the headline total includes extras one vendor chose to
                 offer and another did not. -->
            <td class="money strong">{{ money(row.comparableTotal, row.currency) }}</td>
            <td class="money muted">{{ row.optionalTotal > 0 ? money(row.optionalTotal, row.currency) : '—' }}</td>
            <td class="money">{{ money(row.total, row.currency) }}</td>
            <td class="money muted">{{ row.depositAmount ? money(row.depositAmount, row.currency) : '—' }}</td>

            <td class="actions">
              <OfferDecision :quote-id="row.quoteId" status="SENT" :vendor="row.vendorName" :total="money(row.total, row.currency)" :busy="busy" v-on="answers" />
            </td>
          </tr>
        </tbody>
      </table>
      </div>

      <p class="explain">{{ t('deals.priceIsNotDate') }}</p>
      <p class="explain">{{ t('quotes.comparableExplain') }}</p>

      <section class="details">
        <article v-for="row in rows" :key="row.quoteId" class="detail">
          <h2>{{ row.vendorName }}</h2>
          <p v-if="row.expiresAt" class="expiry">{{ t('quotes.expires', { when: formatDate(row.expiresAt) }) }}</p>

          <h3>{{ t('quotes.included') }}</h3>
          <ul><li v-for="line in row.included" :key="line">{{ line }}</li></ul>

          <template v-if="row.optional.length">
            <h3>{{ t('quotes.optional') }}</h3>
            <ul><li v-for="line in row.optional" :key="line">{{ line }}</li></ul>
          </template>
        </article>
      </section>
    </template>

    <template v-if="!loading && deals.length">
      <h2 class="part">{{ t('deals.all') }}</h2>
      <ul class="deals">
        <li v-for="deal in deals" :key="deal.inquiryId" class="deal" :data-testid="`deal-${deal.inquiryId}`">
          <div class="deal__head">
            <strong>{{ deal.vendorName || '—' }}</strong>
            <span>{{ standing(deal) }}</span>
          </div>
          <p class="deal__asked">{{ t('deals.askedOn', { date: formatDay(deal.askedAt, locale) }) }}<template v-if="deal.quote"> · {{ money(deal.quote.total, deal.quote.currency) }}</template></p>
          <BookingCard v-if="deal.booking" side="client" :booking="deal.booking" :currency="deal.quote?.currency" @changed="load" />
          <OfferDecision v-if="deal.quote?.status === 'EXPIRED'" :quote-id="deal.quote.id" status="EXPIRED" :vendor="deal.vendorName || ''" :busy="busy" v-on="answers" />
          <OfferVersions v-if="deal.quote" :key="`${deal.quote.id}-${deal.quote.status}`" :inquiry-id="deal.inquiryId" />
          <DealThread :inquiry-id="deal.inquiryId" :vendor-name="deal.vendorName || ''" />
        </li>
      </ul>
    </template>

    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </div>
</template>

<script setup>
import { getErrorMessage } from '@/services/apiError'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import AgencyQuotesPanel from '@/components/agency/AgencyQuotesPanel.vue'
import EventServicesPanel from '@/components/agency/EventServicesPanel.vue'
import { useKeepsVendors } from '@/composables/useKeepsVendors'
import EventVendorContacts from '@/components/vendor/EventVendorContacts.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import OfferDecision from '@/components/deals/OfferDecision.vue'
import OfferVersions from '@/components/deals/OfferVersions.vue'
import DealThread from '@/components/deals/DealThread.vue'
import BookingCard from '@/components/deals/BookingCard.vue'
import { quotesService } from '@/services/quotes.service'
import { usePublicContent } from '@/composables/usePublicContent'
import { bookingsService } from '@/services/bookings.service'
import { onboardingStore } from '@/store/onboarding.store'
import { formatDay, formatMoney } from '@/utils/agencyFormat'

/**
 * Where the couple stands with every vendor they asked: offers still to
 * decide on side by side, then each inquiry with the booking it led to.
 */

const { t, locale } = useI18n()
const route = useRoute()
const { has, load: askWhatIsPublic } = usePublicContent()

/** The agency's own prices are for its staff; a couple reads this page too. */
const { keepsVendors, seesPrices } = useKeepsVendors()
/** Read again once an offer became an agreed service. */
const agreed = ref(0)

const rows = ref([])
const deals = ref([])
const busy = ref(false)
const loading = ref(true)
const error = ref('')

onMounted(load)
onMounted(() => askWhatIsPublic(locale.value))

async function load() {
  // Only the first time: a reload keeps the page, and its scroll, in place.
  loading.value = !deals.value.length
  try {
    const [offers, mine] = await Promise.all([quotesService.compare(), bookingsService.deals()])
    // An organizer asks for several weddings; this page is about one. A question
    // sent before there was an event belongs to no other, so it stays.
    deals.value = (mine?.data ?? []).filter((deal) => !deal.eventId || deal.eventId === onboardingStore.eventId)
    const here = new Set(deals.value.map((deal) => deal.quote?.id))
    rows.value = (offers?.data ?? []).filter((row) => here.has(row.quoteId))
  } catch (e) {
    error.value = getErrorMessage(e)
  } finally {
    loading.value = false
  }
}

/** Marked on the comparable total, not the headline one — otherwise a vendor
 *  who bundles an album looks more expensive than one who charges for it. */
const cheapestId = computed(() => {
  if (!rows.value.length) return null
  return rows.value.reduce((best, row) =>
    Number(row.comparableTotal) < Number(best.comparableTotal) ? row : best).quoteId
})

async function decide(action) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    await action()
  } catch (e) {
    error.value = getErrorMessage(e)
  }
  const problem = error.value
  // Refused usually means it changed meanwhile: show what is true now, and why.
  await load()
  error.value = problem || error.value
  busy.value = false
}

/** The offer's own buttons ask and explain; this page only carries the answer. */
const answers = {
  accept: (id) => decide(() => quotesService.accept(id)),
  decline: (id, reason) => decide(() => quotesService.decline(id, reason)),
  correction: (id, note) => decide(() => quotesService.correction(id, note)),
}

/** The one line that says what happens next. */
function standing(deal) {
  if (deal.booking && !deal.booking.vendorConfirmedAt && !['CANCELLED', 'EXPIRED'].includes(deal.booking.stage)) return t('deals.awaitsConfirmation')
  if (deal.booking) return t(`deals.stage.${deal.booking.stage || 'TENTATIVE'}`)
  if (deal.quote) return t(`deals.quoteStatus.${deal.quote.status}`)
  return t(deal.inquiryStatus === 'DECLINED' ? 'deals.vendorDeclined' : 'deals.waitingOffer')
}

function money(amount, currency) {
  return amount == null ? '—' : formatMoney(amount, currency, locale.value)
}

function formatDate(iso) {
  try {
    return new Date(iso).toLocaleDateString(locale.value, { day: 'numeric', month: 'long' })
  } catch {
    return iso
  }
}
</script>

<style scoped src="../../components/deals/deals.css"></style>
<style scoped>
.part { margin: 8px 0 0; font-size: 18px; }
.scroll { overflow-x: auto; }
.scroll .actions { white-space: nowrap; }
.as-link { display: inline-flex; align-items: center; text-decoration: none; }
.deals { display: grid; gap: 12px; margin: 0; padding: 0; list-style: none; }
.deal { display: grid; gap: 8px; padding: 16px; border: 1px solid #ece8e0; border-radius: 10px; background: #fff; }
.deal__head { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; }
.deal__asked { margin: 0; font-size: 14px; color: #5a5a5a; }
.comparison { display: flex; flex-direction: column; gap: 16px; padding: 4px; }
.head h1 { margin: 0; font-size: 22px; }
.sub { margin: 4px 0 0; font-size: 13px; color: #6b6b6b; }

.offers { width: 100%; min-width: 640px; border-collapse: collapse; background: #fff;
  border: 1px solid #ece8e0; border-radius: 10px; overflow: hidden; }
.offers th, .offers td { padding: 12px 14px; text-align: left; border-bottom: 1px solid #f0eee8; }
.offers th { font-size: 11.5px; text-transform: uppercase; letter-spacing: 0.05em; color: #8a8a8a; }
.offers tr.cheapest { background: #f3f7f1; }

.vendor { font-weight: 600; }
.version { margin-left: 8px; font-size: 11px; color: #8a8a8a; }

.money { font-variant-numeric: tabular-nums; white-space: nowrap; }
.money.strong { font-weight: 600; font-size: 15px; }
.money.muted { color: #8a8a8a; }

.actions { display: flex; gap: 12px; align-items: center; }

.explain { margin: 0; font-size: 11.5px; color: #8a8a8a; }

.details { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); }
.detail { padding: 14px; border-radius: 10px; background: #fff; border: 1px solid #ece8e0; }
.detail h2 { margin: 0; font-size: 15px; }
.detail h3 { margin: 12px 0 4px; font-size: 11.5px; text-transform: uppercase;
  letter-spacing: 0.05em; color: #8a8a8a; }
.detail ul { margin: 0; padding-left: 18px; font-size: 13.5px; }
.expiry { margin: 4px 0 0; font-size: 12px; color: #8f6d1f; }


.state { color: #6b6b6b; }
.error { font-size: 13px; color: #a3271f; }
</style>
