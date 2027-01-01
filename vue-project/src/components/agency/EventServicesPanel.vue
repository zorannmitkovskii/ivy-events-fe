<template>
  <section class="panel" aria-labelledby="event-services" data-testid="agency-services">
    <div class="head">
      <h2 id="event-services">{{ t('vendorPrices.taken.title') }}</h2>
      <ButtonMain v-if="mayChange && valid.length" variant="outline" type="button" data-testid="service-take" @click="openForm">{{ t('vendorPrices.taken.add') }}</ButtonMain>
    </div>
    <p class="hint">{{ t('vendorPrices.taken.hint') }}</p>
    <p v-if="failed" role="alert">{{ t('vendorPrices.failed') }} <button type="button" class="link" @click="load">{{ t('directory.retry') }}</button></p>
    <ul v-else-if="rows.length" class="rows">
      <li v-for="row in rows" :key="row.id" data-testid="agency-service">
        <div>
          <b>{{ row.vendorName }}</b> · {{ row.service }}
          <small>{{ line(row) }}</small>
          <p class="term"><b class="state" :class="row.state">{{ t(`serviceBooking.state.${row.state}`) }}</b> {{ termOf(row) }}</p>
          <small v-if="row.state === 'CONFIRMED'">{{ t('serviceBooking.by', { name: row.confirmedBy, date: dayText(row.confirmedAt, locale) }) }}</small>
          <small v-if="row.state === 'HELD'">{{ t('serviceBooking.until', { date: dayText(row.holdUntil, locale) }) }}</small>
          <p v-if="row.state === 'DATE_CHANGED'" class="warn">{{ t('serviceBooking.askAgain') }}</p>
          <p v-for="(clash, i) in row.conflicts" :key="i" class="warn" data-testid="service-conflict">{{ clashText(clash) }}</p>
          <p v-if="row.budget" class="term" data-testid="service-budget">{{ t('serviceBudget.state', { paid: money(row.budget.paid, row.currency), left: money(row.budget.left, row.currency) }) }}<template v-if="row.budget.dueDate && row.budget.left > 0">, {{ t('budget.dueBy', { date: dayText(row.budget.dueDate, locale) }) }}</template></p>
          <div v-if="row.newer" class="decide" data-testid="service-newer">
            <p class="warn">{{ newerText(row) }}</p>
            <small v-if="row.newer.includes" class="terms">{{ t('agencyQuotes.includes') }}: {{ row.newer.includes }}</small>
            <button v-if="mayChange" type="button" class="link" :disabled="busy" @click="takeNewer(row)">{{ t('newerOffer.take') }}</button>
          </div>
          <div v-if="row.advanceUndecided" class="decide" data-testid="advance-decide">
            <p class="warn">{{ t('serviceBudget.undecided', { paid: money(row.budget.paid, row.currency) }) }}</p>
            <template v-if="mayChange">
              <button type="button" class="link" :disabled="busy" @click="decide(row, 'REFUND')">{{ t('serviceBudget.refund') }}</button>
              <button type="button" class="link" :disabled="busy" @click="decide(row, 'COST')">{{ t('serviceBudget.cost') }}</button>
            </template>
          </div>
          <small v-else-if="row.advanceOutcome">{{ t(`serviceBudget.outcome.${row.advanceOutcome}`) }}</small>
          <p v-if="orderOf(row)" class="term" data-testid="work-order-state">{{ t('workOrder.name') }}: <b>{{ t(`workOrder.state.${orderOf(row).state}`) }}</b></p>
          <p v-if="orderOf(row)?.outdated && orderOf(row).token" class="warn">{{ t('workOrder.outdated') }}</p>
          <ServiceChanges v-if="mayChange && orderOf(row)?.token" :event-id="eventId" :service-id="row.id" @changed="load" />
          <ClientDelivery v-if="mayChange && orderOf(row)?.token" :of="row.id" :read="() => workOrdersService.delivery(eventId, row.id)" :reply="(...answer) => workOrdersService.answerDelivery(eventId, row.id, ...answer)" />
          <SharedProgress :progress="(desk.progress ?? []).filter((one) => one.serviceId === row.id)" />
          <p v-if="ratingOf(row)" class="term">{{ t('vendorRating.yours', ratingOf(row).marks) }}</p>
          <small>{{ t('vendorPrices.taken.on', { date: dayText(row.agreedOn, locale) }) }}</small>
          <small v-if="row.cancellationTerms" class="terms">{{ t('vendorPrices.cancellation') }}: {{ row.cancellationTerms }}</small>
        </div>
        <div class="end">
          <strong v-if="row.amount != null">{{ money(row.amount, row.currency) }}</strong>
          <button type="button" class="link" :aria-label="`${t('serviceBooking.open')}: ${row.vendorName}, ${row.service}`" data-testid="service-book" @click="booking = row">{{ t('serviceBooking.open') }}</button>
          <button v-if="mayChange && row.state === 'CONFIRMED' && row.budget?.agreed !== row.amount" type="button" class="link" :aria-label="`${t('serviceBudget.open')}: ${row.vendorName}, ${row.service}`" data-testid="service-to-budget" @click="budgeting = row">{{ t('serviceBudget.open') }}</button>
          <button v-if="mayChange && row.state !== 'CANCELLED'" type="button" class="link" :aria-label="`${t('workOrder.name')}: ${row.vendorName}, ${row.service}`" data-testid="work-order-open" @click="ordering = row">{{ t('workOrder.name') }}</button>
          <button v-if="row.state === 'CONFIRMED' && row.date < localToday()" type="button" class="link" :aria-label="`${t('vendorRating.rate')}: ${row.vendorName}, ${row.service}`" data-testid="service-rate" @click="rating = row">{{ t('vendorRating.rate') }}</button>
          <button v-if="mayChange && !row.budget && !KEPT.includes(row.state)" type="button" class="link" :aria-label="`${t('common.delete')}: ${row.vendorName}, ${row.service}`" @click="remove(row)">{{ t('common.delete') }}</button>
        </div>
      </li>
    </ul>
    <p v-else-if="loaded">{{ t(mayChange && !valid.length ? 'vendorPrices.taken.noPrices' : 'vendorPrices.taken.none') }}
      <router-link v-if="mayChange && !valid.length" :to="{ name: 'agency.vendors', params: { lang: locale } }">{{ t('vendorPrices.taken.toPrices') }}</router-link>
    </p>
    <p v-if="problem && !open" class="err" role="alert">{{ problem }}</p>

    <ServiceBookingDialog :event-id="eventId" :event-date="eventDate" :service="booking" @close="booking = null" @saved="booked" />

    <ServiceToBudgetDialog :event-id="eventId" :service="budgeting" @close="budgeting = null" @saved="take" />

    <WorkOrderDialog :event-id="eventId" :event-date="eventDate" :service="ordering" :desk="desk" @close="ordering = null" @changed="desk = $event" />

    <ServiceRatingDialog :event-id="eventId" :service="rating" :rating="rating && ratingOf(rating)" @close="rating = null" @saved="ratings = $event; rating = null" />

    <BaseModal :open="open" :title="t('vendorPrices.taken.add')" @close="open = false">
      <form id="take-service" class="form" novalidate @submit.prevent="save">
        <label class="wide"><span>{{ t('vendorPrices.service') }}</span>
          <select id="take-price" v-model="priceId" class="input"><option v-for="price in valid" :key="price.id" :value="price.id">{{ price.vendorName }} · {{ price.service }}</option></select>
        </label>
        <label><span>{{ t('vendorPrices.taken.quantity') }}</span><input id="take-quantity" v-model="quantity" class="input" type="number" min="1" step="1" inputmode="numeric" /></label>
        <p v-if="chosen" class="wide">{{ money(chosen.price, chosen.currency) }} {{ t(`vendorPrices.per.${chosen.unit}`) }} × {{ quantity || 0 }} = <b data-testid="take-total">{{ money(chosen.price * (quantity || 0), chosen.currency) }}</b></p>
        <p v-if="problem" class="err wide" role="alert">{{ problem }}</p>
      </form>
      <template #footer>
        <ButtonMain variant="outline" type="button" @click="open = false">{{ t('common.cancel') }}</ButtonMain>
        <ButtonMain variant="main" type="submit" form="take-service" :loading="busy">{{ t('common.save') }}</ButtonMain>
      </template>
    </BaseModal>
  </section>
</template>

<script setup>
/** What the agency took for this event from its own vendors. For its staff alone: a client's page never mounts it (AG-84). */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import ButtonMain from '@/components/generic/ButtonMain.vue'
import ServiceBookingDialog from '@/components/agency/ServiceBookingDialog.vue'
import ServiceToBudgetDialog from '@/components/agency/ServiceToBudgetDialog.vue'
import ServiceChanges from '@/components/agency/ServiceChanges.vue'
import ServiceRatingDialog from '@/components/agency/ServiceRatingDialog.vue'
import ClientDelivery from '@/components/deals/ClientDelivery.vue'
import SharedProgress from '@/components/deals/SharedProgress.vue'
import WorkOrderDialog from '@/components/agency/WorkOrderDialog.vue'
import { dayText } from '@/composables/useAdminNames'
import { confirmDialog } from '@/composables/useConfirm'
import { localToday } from '@/composables/useLeadPipeline'
import { agencyVendorsService } from '@/services/agencyVendors.service'
import { getErrorMessage } from '@/services/apiError'
import { eventsService } from '@/services/events.service'
import { vendorRatingsService } from '@/services/vendorRatings.service'
import { workOrdersService } from '@/services/workOrders.service'
import { bookingTerm } from '@/utils/bookingTerm'
import { formatMoney } from '@/utils/agencyFormat'

const props = defineProps({ eventId: { type: String, required: true }, mayChange: Boolean })
const { t, locale } = useI18n()

const rows = ref([])
const prices = ref([])
const loaded = ref(false)
const failed = ref(false)
const open = ref(false)
const booking = ref(null)
const budgeting = ref(null)
const ordering = ref(null)
const rating = ref(null)
const desk = ref({ orders: [], papers: [] })
const ratings = ref([])
const eventDate = ref('')
const priceId = ref('')
const quantity = ref(1)
const busy = ref(false)
const problem = ref('')

const valid = computed(() => prices.value.filter((price) => price.state === 'VALID' && price.vendorName))
const chosen = computed(() => valid.value.find((price) => price.id === priceId.value))
const money = (value, currency) => formatMoney(value, currency, locale.value)
const line = (row) => row.unitPrice == null ? `× ${row.quantity}` : `${money(row.unitPrice, row.currency)} ${t(`vendorPrices.per.${row.unit}`)} × ${row.quantity}`

/** What a vendor had agreed to stays written, also when it is cancelled (AG-89). */
const KEPT = ['CONFIRMED', 'CANCELLED', 'DATE_CHANGED']
const orderOf = (row) => desk.value.orders.find((order) => order.serviceId === row.id)
const ratingOf = (row) => ratings.value.find((one) => one.serviceId === row.id)
const termOf = (row) => [bookingTerm(row, locale.value), row.resource].filter(Boolean).join(' · ')
const clashText = (clash) => t(clash.event ? 'serviceBooking.conflict' : 'serviceBooking.conflictOther', { event: clash.event, term: bookingTerm(clash, locale.value) })

/** A cancelled service took its work order with it. */
function booked(list) {
  take(list)
  return loadBeside(props.eventId)
}

/** The orders and marks are beside the services: without them the list still stands. */
async function loadBeside(id) {
  const [orders, mine] = await Promise.all([props.mayChange ? workOrdersService.all(id).catch(() => null) : null, vendorRatingsService.mine(id).catch(() => null)])
  if (id !== props.eventId) return
  desk.value = orders || { orders: [], papers: [] }
  ratings.value = mine || []
}

function take(list) {
  rows.value = list
  open.value = false
  booking.value = null
  budgeting.value = null
}

watch(() => props.eventId, load, { immediate: true })
watch(priceId, () => { quantity.value = chosen.value?.minimum || 1 })

async function load() {
  const id = props.eventId
  try {
    const [taken, terms, vendors] = await Promise.all([agencyVendorsService.taken(id),
      props.mayChange ? agencyVendorsService.prices() : [], props.mayChange ? agencyVendorsService.list() : []])
    if (id !== props.eventId) return
    // An archived vendor is out of the usual choice (AG-83).
    const names = new Map(vendors.filter((vendor) => !vendor.archived).map((vendor) => [vendor.id, vendor.name]))
    rows.value = taken
    prices.value = terms.map((price) => ({ ...price, vendorName: names.get(price.agencyVendorId) }))
    failed.value = false
    loaded.value = true
    await loadBeside(id)
    const event = await eventsService.getById(id).catch(() => null)
    eventDate.value = (event?.data ?? event)?.date || ''
  } catch {
    failed.value = true
  }
}

function openForm() {
  priceId.value = valid.value[0].id
  quantity.value = valid.value[0].minimum || 1
  problem.value = ''
  open.value = true
}

async function run(action) {
  if (busy.value) return
  busy.value = true
  problem.value = ''
  try {
    take(await action())
    await loadBeside(props.eventId)
  } catch (failure) {
    problem.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}

function save() {
  const wanted = Number(quantity.value)
  if (!Number.isInteger(wanted) || wanted < (chosen.value.minimum || 1)) {
    problem.value = t('vendorPrices.taken.tooFew', { n: chosen.value.minimum || 1 })
    return
  }
  return run(() => agencyVendorsService.take(props.eventId, { priceId: priceId.value, quantity: wanted }))
}

/** What the change costs is said before it is agreed to. */
function newerText({ newer, amount, currency }) {
  const facts = { now: money(amount, currency), next: money(newer.price, newer.currency), n: newer.version }
  if (newer.difference == null || Number(newer.difference) === 0) return t('newerOffer.same', facts)
  return t(newer.difference > 0 ? 'newerOffer.more' : 'newerOffer.less', { ...facts, by: money(Math.abs(newer.difference), currency) })
}

async function takeNewer(row) {
  if (await confirmDialog(t(row.budget ? 'newerOffer.confirmBudget' : 'newerOffer.confirm', { vendor: row.vendorName, price: money(row.newer.price, row.newer.currency) }))) {
    await run(() => agencyVendorsService.takeNewer(props.eventId, row.id, row.newer.version))
  }
}

async function decide(row, outcome) {
  const paid = money(row.budget.paid, row.currency)
  if (await confirmDialog(t(`serviceBudget.confirm.${outcome}`, { paid, vendor: row.vendorName }))) {
    await run(() => agencyVendorsService.decideAdvance(props.eventId, row.id, outcome))
  }
}

async function remove(row) {
  if (await confirmDialog(t('vendorPrices.taken.confirmRemove', { vendor: row.vendorName, service: row.service }), { danger: true })) {
    await run(() => agencyVendorsService.giveUp(props.eventId, row.id))
  }
}
</script>

<style scoped src="../dashboard/budget/budget-form.css"></style>
<style scoped>
.panel { padding: 18px; border: 1px solid var(--line, #ddd); border-radius: 14px; background: var(--card); }
.panel p { margin: 0; }
.panel a { text-decoration: underline; }
.head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; }
.head h2 { margin: 0; font-size: 18px; }
.panel .hint { margin: 4px 0 8px; font-size: 14px; opacity: 0.85; }
.rows { margin: 0; padding: 0; list-style: none; }
.rows li { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 6px 20px; padding: 12px 0; border-top: 1px solid var(--line, #ddd); }
.rows li > div { min-width: 0; overflow-wrap: anywhere; }
.rows small { display: block; font-size: 14px; opacity: 0.85; }
.terms { white-space: pre-line; }
.rows .term { margin: 6px 0 2px; font-size: 14px; }
.state { padding: 2px 10px; border: 1px solid currentColor; border-radius: 999px; }
.state.CONFIRMED { color: var(--green-ink, #245c3f); }
.state.HOLD_EXPIRED, .state.DATE_CHANGED, .rows .warn { color: var(--rose-ink, #a4312a); }
.rows .warn { margin: 4px 0; font-size: 14px; font-weight: 600; }
.decide .link { margin-right: 16px; }
.end { display: flex; flex-wrap: wrap; align-items: center; gap: 16px; }
.link { min-height: 44px; padding: 0; border: 0; background: none; color: inherit; font: inherit; font-size: 14px; font-weight: 600; text-decoration: underline; cursor: pointer; }
</style>
