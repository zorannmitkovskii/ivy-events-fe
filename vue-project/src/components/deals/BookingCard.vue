<template>
  <section class="booking" :data-testid="`booking-${booking.id}`">
    <header class="booking__head">
      <strong>{{ booking.title || t('deals.booking') }}</strong>
      <span class="booking__stage" :class="`is-${booking.stage}`" data-testid="booking-stage">{{ stageLabel }}</span>
    </header>
    <p class="booking__date">{{ termText(booking.startsAt, booking.endsAt, locale) }}</p>
    <p v-if="heldUntil" class="booking__note" data-testid="held-until">{{ t('deals.heldUntil', { when: heldUntil }) }}</p>
    <p v-else-if="booking.stage !== 'CONFIRMED' && !ended && booking.holdReleasedAt" class="booking__note">{{ t('deals.hold.lapsed') }}</p>

    <p v-if="cancelled" class="booking__note">
      {{ t('deals.cancelledBecause', { reason: booking.cancellationReason || '—' }) }}
    </p>
    <p v-else-if="booking.stage === 'EXPIRED'" class="booking__note">{{ t('deals.expiredNote') }}</p>
    <p v-else-if="!booking.vendorConfirmedAt" class="booking__note">
      {{ booking.clientConfirmedAt ? t(side === 'vendor' ? 'deals.vendorShouldConfirm' : 'deals.waitingVendor') : t('deals.waitingClient') }}
    </p>

    <template v-if="!ended && booking.vendorConfirmedAt">
      <ul v-if="installments.length" class="pay-plan" data-testid="payment-plan">
        <li v-for="item in installments" :key="item.id">
          <span>
            <b>{{ te(`deals.kind.${item.kind}`) ? t(`deals.kind.${item.kind}`) : item.label }}</b>
            <small>{{ t('deals.due', { date: formatDay(item.dueDate, locale) }) }}</small>
          </span>
          <span class="pay-plan__money">{{ formatMoney(item.amountPaid, currency, locale) }} / {{ formatMoney(item.amountDue, currency, locale) }}</span>
          <button
            v-if="side === 'vendor' && left(item) > 0"
            type="button"
            class="deal-btn"
            :disabled="busy"
            @click="markPaid(item)"
          >{{ t('deals.markPaid') }}</button>
          <span v-else-if="left(item) <= 0" class="pay-plan__paid">{{ t('deals.paid') }}</span>
        </li>
      </ul>
      <button v-else-if="planLoaded" type="button" class="deal-btn" :disabled="busy" data-testid="build-plan" @click="buildPlan">
        {{ t('deals.buildPlan') }}
      </button>
    </template>

    <BookingPlan v-if="side === 'vendor' && !ended && can('vendor:calendar')" :booking-id="booking.id" />

    <SharedProgress v-if="side === 'client'" :progress="progress" />

    <ClientDelivery v-if="side === 'client' && booking.vendorConfirmedAt && !ended" :of="booking.id" :read="readDelivery" :reply="replyDelivery" />

    <ClientReview v-if="side === 'client' && booking.vendorConfirmedAt && !ended && over" :booking-id="booking.id" />

    <BookingAmounts v-if="booking.clientConfirmedAt && !ended" :booking-id="booking.id" :side="side" />

    <BookingPapers v-if="booking.clientConfirmedAt && (side === 'client' || can('vendor:quotes'))" :booking-id="booking.id" :side="side" />

    <SharedInvoices v-if="side === 'client' && booking.vendorConfirmedAt" :booking-id="booking.id" />

    <DateChanges v-if="booking.clientConfirmedAt && !ended && booking.stage !== 'COMPLETED'" :changes="changes" :side="side" :term="booking" can-ask :busy="busy" @ask="askDate" @answer="answerDate" />

    <p v-if="error" class="booking__error" role="alert">{{ error }}</p>

    <div v-if="!ended && booking.stage !== 'COMPLETED' && booking.clientConfirmedAt" class="booking__actions">
      <button
        v-if="side === 'vendor' && !booking.vendorConfirmedAt"
        type="button"
        class="deal-btn deal-btn--main"
        :disabled="busy"
        data-testid="confirm-booking"
        @click="confirmDate"
      >{{ t('deals.confirmDate') }}</button>
      <button type="button" class="deal-btn deal-btn--quiet" :disabled="busy" data-testid="cancel-booking" @click="cancelling = true">
        {{ t('deals.cancelBooking') }}
      </button>
    </div>

    <BaseModal :open="cancelling" :title="t('deals.cancelBooking')" @close="cancelling = false">
      <form :id="formId" class="cancel" @submit.prevent="cancel">
        <p>{{ t('deals.cancelEffect') }}</p>
        <p v-if="soon" class="cancel__warning">{{ t('deals.cancelSoon') }}</p>
        <label :for="`${formId}-reason`">{{ t('deals.cancelReason') }}</label>
        <textarea :id="`${formId}-reason`" v-model.trim="reason" rows="3" maxlength="300" required></textarea>
      </form>
      <template #footer>
        <button type="button" class="deal-btn" @click="cancelling = false">{{ t('deals.keepBooking') }}</button>
        <button type="submit" :form="formId" class="deal-btn deal-btn--danger" :disabled="!reason || busy" data-testid="cancel-booking-confirm">
          {{ t('deals.cancelBooking') }}
        </button>
      </template>
    </BaseModal>
  </section>
</template>

<script setup>
import { computed, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BookingAmounts from '@/components/deals/BookingAmounts.vue'
import BookingPapers from '@/components/deals/BookingPapers.vue'
import ClientDelivery from '@/components/deals/ClientDelivery.vue'
import ClientReview from '@/components/deals/ClientReview.vue'
import DateChanges from '@/components/deals/DateChanges.vue'
import SharedInvoices from '@/components/deals/SharedInvoices.vue'
import SharedProgress from '@/components/deals/SharedProgress.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import BookingPlan from '@/components/vendor/resources/BookingPlan.vue'
import { usePrivileges } from '@/composables/usePrivileges'
import { bookingsService } from '@/services/bookings.service'
import { getErrorMessage } from '@/services/apiError'
import { confirmDialog } from '@/composables/useConfirm'
import { momentText } from '@/composables/useAdminNames'
import { formatDay, formatMoney } from '@/utils/agencyFormat'
import { termText } from '@/utils/termText'

/** One booking, for the client or for the vendor: its stage, its payments, and what this side may do. */
const props = defineProps({
  booking: { type: Object, required: true },
  side: { type: String, required: true, validator: (v) => ['client', 'vendor'].includes(v) },
  currency: { type: String, default: 'MKD' },
})
const emit = defineEmits(['changed'])

/** Under ten days the server treats a cancellation as critical and tells everybody. */
const CRITICAL_DAYS = 10
const DAY_MS = 86400000

const { t, te, locale } = useI18n()
const formId = useId()
const { can } = usePrivileges()
const busy = ref(false)
const error = ref('')
const installments = ref([])
const planLoaded = ref(false)
const cancelling = ref(false)
const reason = ref('')

const cancelled = computed(() => props.booking.stage === 'CANCELLED')
/** Called off, or let go because its time ran out: two different ends, neither of them a booking. */
const ended = computed(() => cancelled.value || props.booking.stage === 'EXPIRED')
/** A kept date is not a confirmed one, on either side's screen (VD-21). */
const stageLabel = computed(() => (!ended.value && !props.booking.vendorConfirmedAt
  ? t('deals.awaitsConfirmation')
  : t(`deals.stage.${props.booking.stage || 'TENTATIVE'}`)))
const heldUntil = computed(() => (!ended.value && !props.booking.vendorConfirmedAt && props.booking.holdUntil && !props.booking.holdReleasedAt
  ? momentText(props.booking.holdUntil, locale.value) : ''))
const over = computed(() => new Date(props.booking.endsAt || props.booking.startsAt) < Date.now())
const soon = computed(() => new Date(props.booking.startsAt) - Date.now() < CRITICAL_DAYS * DAY_MS)
const left = (item) => Number(item.amountDue) - Number(item.amountPaid)
const rowsOf = (response) => [response?.data, response].find(Array.isArray) ?? []

async function loadPlan() {
  installments.value = []
  planLoaded.value = false
  if (ended.value || !props.booking.vendorConfirmedAt) return
  try {
    installments.value = rowsOf(await bookingsService.schedule(props.booking.id))
    planLoaded.value = true
  } catch (failure) {
    error.value = getErrorMessage(failure)
  }
}

const changes = ref([])

async function loadChanges() {
  changes.value = []
  if (!props.booking.clientConfirmedAt || ended.value) return
  try {
    changes.value = rowsOf(await bookingsService.dateChanges(props.booking.id))
  } catch (failure) {
    error.value = getErrorMessage(failure)
  }
}

const progress = ref([])

/** Beside the booking: without it the card still says what was agreed. */
async function loadProgress() {
  progress.value = []
  if (props.side !== 'client' || !props.booking.vendorConfirmedAt) return
  progress.value = rowsOf(await bookingsService.progress?.(props.booking.id)?.catch(() => null))
}

const readDelivery = async () => (await bookingsService.delivery(props.booking.id))?.data
const replyDelivery = async (...answer) => (await bookingsService.answerDelivery(props.booking.id, ...answer))?.data

async function askDate(change) {
  if (await run(() => bookingsService.askDate(props.booking.id, change), { reload: false })) await loadChanges()
}

async function answerDate(yes) {
  const answered = await run(() => (yes ? bookingsService.acceptDate(props.booking.id) : bookingsService.declineDate(props.booking.id)), { reload: yes })
  // A conflict leaves the old date and the question both standing.
  if (answered) await loadChanges()
}

async function run(action, { reload = true } = {}) {
  if (busy.value) return false
  busy.value = true
  error.value = ''
  try {
    await action()
    if (reload) emit('changed')
    return true
  } catch (failure) {
    error.value = getErrorMessage(failure)
    return false
  } finally {
    busy.value = false
  }
}

/** Both sides read the same time before it becomes binding (VD-22). */
async function confirmDate() {
  const when = termText(props.booking.startsAt, props.booking.endsAt, locale.value)
  if (await confirmDialog(t('deals.confirmDateSure', { when }), { confirmLabel: t('deals.confirmDate') })) {
    await run(() => bookingsService.confirmAsVendor(props.booking.id))
  }
}

const buildPlan = () => run(async () => {
  installments.value = rowsOf(await bookingsService.buildSchedule(props.booking.id))
}, { reload: false })

async function markPaid(item) {
  const amount = left(item)
  const sure = await confirmDialog(t('deals.markPaidConfirm', { amount: formatMoney(amount, props.currency, locale.value) }), { confirmLabel: t('deals.markPaid') })
  if (!sure) return
  if (await run(() => bookingsService.recordPayment(item.id, amount), { reload: false })) await loadPlan()
}

async function cancel() {
  if (!reason.value) return
  await run(() => bookingsService.cancel(props.booking.id, reason.value))
  cancelling.value = false
}

watch(() => [props.booking.id, props.booking.stage], () => { loadPlan(); loadChanges(); loadProgress() }, { immediate: true })
</script>

<style scoped src="./deals.css"></style>
<style scoped>
.booking { display: grid; gap: 8px; padding: 14px; border: 1px solid var(--line, #d9d5ca); border-radius: 10px; }
.booking p { margin: 0; }
.booking__head { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; }
.booking__stage { padding: 2px 10px; border-radius: 999px; background: var(--gold-soft, #f6ecd4); font-size: 13px; }
.booking__stage.is-CONFIRMED, .booking__stage.is-COMPLETED { background: #dfeee1; color: #1f4d3a; }
.booking__stage.is-EXPIRED { background: var(--mist-2, #ecebe6); color: var(--ink-2, #4b5a52); }
.booking__stage.is-CANCELLED { background: #f7e1df; color: #8c2a24; }
.booking__date, .booking__note { color: var(--ink-2, #4b5a52); font-size: 14px; }
.booking__error { color: #a4312a; font-size: 14px; }
.booking__actions { display: flex; flex-wrap: wrap; gap: 8px; }
.pay-plan { margin: 0; padding: 0; list-style: none; }
.pay-plan li { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; padding: 8px 0; border-top: 1px solid var(--line, #e8e4da); }
.pay-plan li > span:first-child { flex: 1 1 140px; }
.pay-plan small { display: block; color: var(--ink-2, #4b5a52); }
.pay-plan__money { font-variant-numeric: tabular-nums; }
.pay-plan__paid { color: #1f4d3a; font-weight: 600; }
.cancel { display: grid; gap: 8px; }
.cancel textarea { padding: 10px; border: 1px solid var(--line, #d9d5ca); border-radius: 10px; font: inherit; }
.cancel__warning { margin: 0; padding: 10px 12px; border-radius: 10px; background: #f7e1df; color: #8c2a24; }
</style>
