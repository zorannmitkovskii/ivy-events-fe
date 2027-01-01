<template>
  <main class="offer">
    <p v-if="state === 'loading'" role="status">{{ t('common.loading') }}</p>
    <section v-else-if="state !== 'ready'" class="paper" role="alert">
      <h1>{{ t(state === 'closed' ? 'guestOffer.closed' : 'guestOffer.failed') }}</h1>
      <p>{{ t(state === 'closed' ? 'guestOffer.closedHint' : 'guestOffer.failedHint') }}</p>
      <button v-if="state === 'failed'" type="button" class="deal-btn deal-btn--main" @click="load">{{ t('directory.retry') }}</button>
    </section>
    <article v-else class="paper">
      <p class="from">{{ view.vendorName }}</p>
      <h1>{{ latest?.title || t('deals.quoteTitle') }}</h1>
      <p v-if="view.clientName">{{ t('guestOffer.for', { name: view.clientName }) }}</p>

      <template v-if="latest">
        <p class="standing" role="status" data-testid="offer-status">{{ t(`deals.quoteStatus.${latest.status}`) }}<template v-if="latest.status === 'SENT' && holdUntil">. {{ t('deals.heldUntil', { when: momentText(holdUntil, locale) }) }}</template></p>
        <OfferSheet :quote="latest" :read="(id, lang) => guestOfferService.pdf(token, id, lang)" />
        <p v-if="latest.status === 'SENT'" class="quiet">{{ t('deals.priceIsNotDate') }}</p>
        <OfferDecision :quote-id="latest.id" :status="latest.status" :vendor="view.vendorName || ''" :total="formatMoney(latest.total, latest.currency, locale)" :busy="busy"
          @accept="(id) => act(() => guestOfferService.accept(token, id))"
          @decline="(id, note) => act(() => guestOfferService.decline(token, id, note))"
          @correction="(id, note) => act(() => guestOfferService.correction(token, id, note))" />
      </template>
      <p v-else>{{ t('guestOffer.none') }}</p>

      <section v-if="view.booking && latest?.status === 'ACCEPTED'" class="term" data-testid="offer-booking">
        <h2>{{ t('deals.booking') }}</h2>
        <p><b>{{ t(`deals.stage.${view.booking.stage}`) }}</b> · {{ termText(view.booking.startsAt, view.booking.endsAt, locale) }}</p>
        <p v-if="view.booking.stage !== 'CANCELLED' && view.booking.stage !== 'EXPIRED' && !view.booking.vendorConfirmedAt" class="quiet">{{ t('deals.waitingVendor') }}</p>
        <p v-if="view.booking.stage === 'CANCELLED'">{{ t('deals.cancelledBecause', { reason: view.booking.cancellationReason || '—' }) }}</p>
        <DateChanges v-else class="other-dates" :changes="view.dateChanges ?? []" side="client" :term="view.booking" :busy="busy" @answer="(yes) => act(() => guestOfferService.answerDate(token, yes, null))" />
        <DeliveredVersions v-if="view.delivery && !['CANCELLED', 'EXPIRED'].includes(view.booking.stage)" :key="`delivery-${turn}`" :versions="view.delivery.versions" :deliver-by="view.delivery.deliverBy" can-answer :busy="busy" @answer="(id, yes, note) => act(() => guestOfferService.answerDelivery(token, id, yes, note))" />
        <AmountList v-if="view.amounts?.amounts.length && !['CANCELLED', 'EXPIRED'].includes(view.booking.stage)" :key="turn" :amounts="view.amounts.amounts" side="client" :busy="busy"
          @ask="(id, what) => act(() => guestOfferService.askAmount(token, id, what))" @answer="(id, yes, note) => act(() => guestOfferService.answerAmount(token, id, yes, note))" />
      </section>

      <p v-if="problem" class="problem" role="alert">{{ problem }}</p>
      <OfferVersions v-if="view.versions.length > 1" :given="view.versions" />
      <p class="quiet private">{{ t('guestOffer.private') }}</p>
    </article>
  </main>
</template>

<script setup>
/** The offer a client without an account opens from the e-mail (VD-20). The link is the key to it. */
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import AmountList from '@/components/deals/AmountList.vue'
import DateChanges from '@/components/deals/DateChanges.vue'
import DeliveredVersions from '@/components/deals/DeliveredVersions.vue'
import OfferDecision from '@/components/deals/OfferDecision.vue'
import OfferSheet from '@/components/deals/OfferSheet.vue'
import OfferVersions from '@/components/deals/OfferVersions.vue'
import { momentText } from '@/composables/useAdminNames'
import { getErrorMessage } from '@/services/apiError'
import { guestOfferService } from '@/services/guestOffer.service'
import { formatMoney } from '@/utils/agencyFormat'
import { termText } from '@/utils/termText'

const { t, locale } = useI18n()
const token = String(useRoute().params.token)
const state = ref('loading')
const view = ref(null)
const busy = ref(false)
const problem = ref('')
/** A fresh list after every answer. */
const turn = ref(0)
watch(view, () => { turn.value++ })

const latest = computed(() => view.value?.versions?.[0] ?? null)
const holdUntil = computed(() => (view.value?.booking?.holdReleasedAt ? null : view.value?.booking?.holdUntil))

async function load() {
  try {
    view.value = (await guestOfferService.read(token))?.data
    state.value = 'ready'
  } catch (failure) {
    state.value = [404, 410].includes(failure?.status ?? failure?.response?.status) ? 'closed' : 'failed'
  }
}

async function act(answer) {
  if (busy.value) return
  busy.value = true
  problem.value = ''
  try {
    view.value = (await answer())?.data
  } catch (failure) {
    problem.value = getErrorMessage(failure)
    // Refused usually means a newer version came meanwhile: show what is true now, and why.
    await load()
  } finally {
    busy.value = false
  }
}

onMounted(load)
</script>

<style scoped src="../components/deals/deals.css"></style>
<style scoped>
.offer { min-height: 100vh; padding: 24px 16px 48px; background: #f6f3ec; color: #22302a; font-size: 16px; line-height: 1.5; --ink: #22302a; --ink-2: #52605a; --line: #e3ded2; --card: #fff; --ivy: #245c3f; --on-ivy: #fff; }
.paper { display: grid; gap: 16px; max-width: 640px; margin: 0 auto; padding: 28px 24px; border-radius: 16px; background: #fff; overflow-wrap: anywhere; }
h1, h2, p { margin: 0; }
h1 { font-size: 24px; line-height: 1.25; }
h2 { margin-bottom: 6px; font-size: 18px; }
.from { font-weight: 600; }
.standing { padding: 10px 14px; border-radius: 10px; background: #f6ecd4; font-weight: 600; }
.term { padding-top: 16px; border-top: 1px solid #e3ded2; }
.other-dates { margin-top: 12px; }
.quiet { color: #52605a; font-size: 14px; }
.problem { color: #a4312a; font-weight: 600; }
</style>
