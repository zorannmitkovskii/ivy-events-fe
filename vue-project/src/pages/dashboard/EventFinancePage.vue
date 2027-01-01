<template>
  <div class="finance">
    <PageHeader :title="t('finance.title')" :subtitle="t('finance.subtitle')" />
    <p v-if="error && !dialog" class="error" role="alert">{{ error }}</p>
    <p v-if="!desk && !error" role="status">{{ t('common.loading') }}</p>

    <template v-if="desk">
      <section v-for="one in desk.figures" :key="one.currency" class="card" data-testid="finance-figures">
        <h2>{{ t('finance.figures.title') }}<span v-if="desk.figures.length > 1"> · {{ one.currency }}</span></h2>
        <p v-if="one.cancelled" class="late">{{ t('finance.cancelledEvent') }}</p>
        <dl>
          <div v-for="key in shownFigures(one)" :key="key"><dt>{{ t(`finance.figures.${key}`) }}</dt>
            <dd :class="{ late: one[key] < 0 && key !== 'returned' && key !== 'calledOff' }" :data-testid="`figure-${key}`">{{ money(one[key], one.currency) }}<small v-if="key === 'margin' && one.percent != null"> {{ one.percent }}%</small></dd></div>
        </dl>
        <p class="quiet">{{ t(one.margin == null ? 'agencyFigures.finance.mixed' : 'finance.figures.explained') }}</p>
      </section>

      <section class="card" data-testid="finance-price">
        <h2>{{ t('finance.price.title') }}</h2>
        <p v-if="!desk.prices.length" class="quiet">{{ t('finance.price.none') }}</p>
        <ul v-else>
          <li v-for="one in shownPrices" :key="one.version" data-testid="price-row">
            <p class="split"><b>{{ money(one.total, one.currency) }}</b><span :class="one.state === 'ACCEPTED' ? 'seen' : 'quiet'">{{ t('offers.version', { n: one.version }) }} · {{ t(`finance.price.states.${one.state}`) }}</span></p>
            <p class="quiet">{{ priceParts(one) }}</p>
            <p v-if="one.note" class="quiet">{{ one.note }}</p>
            <p v-if="one.acceptedAt" class="quiet">{{ t('finance.price.acceptedBy', { name: one.acceptedName, date: momentText(one.acceptedAt, locale) }) }}</p>
            <form v-if="one.state === 'PROPOSED'" class="accept" @submit.prevent="acceptPrice(one)">
              <label>{{ t('finance.price.whoAccepted') }}<input v-model.trim="acceptedBy" type="text" maxlength="160" :disabled="busy" data-testid="price-who" /></label>
              <button type="submit" class="btn btn-ghost btn-sm" :disabled="busy || !acceptedBy" data-testid="price-accept">{{ t('finance.price.accept') }}</button>
            </form>
          </li>
        </ul>
        <p class="acts">
          <button type="button" class="btn btn-primary btn-sm" :disabled="busy" data-testid="price-new" @click="openDialog('price')">{{ t(desk.prices.length ? 'finance.price.another' : 'finance.price.new') }}</button>
          <button v-if="desk.prices.length > shownPrices.length || allPrices" type="button" class="btn btn-ghost btn-sm" @click="allPrices = !allPrices">{{ t(allPrices ? 'agencyFigures.hide' : 'finance.price.history') }}</button>
        </p>
      </section>

      <section class="card" data-testid="finance-plan">
        <h2>{{ t('finance.plan.title') }}</h2>
        <p v-if="!accepted" class="quiet">{{ t('finance.refused.plan.noPrice') }}</p>
        <template v-else>
          <p class="split"><span>{{ t('finance.client.left') }}: <b data-testid="finance-left">{{ money(client.left, client.currency) }}</b></span><span v-if="client.due > 0" class="late">{{ t('finance.figures.clientDue') }}: {{ money(client.due, client.currency) }}</span></p>
          <p v-if="planned !== accepted.total && client.instalments.length" class="late">{{ t('finance.plan.behind') }}</p>
          <InstalmentList :instalments="client.instalments" />
          <p class="acts"><button type="button" class="btn btn-ghost btn-sm" :disabled="busy" data-testid="plan-edit" @click="openDialog('plan')">{{ t(client.instalments.length ? 'finance.plan.edit' : 'finance.plan.make') }}</button></p>
        </template>
      </section>

      <section class="card" data-testid="finance-receipts">
        <h2>{{ t('finance.receipts.title') }}</h2>
        <p v-if="!desk.receipts.length" class="quiet">{{ t('finance.receipts.none') }}</p>
        <ul v-else>
          <li v-for="one in desk.receipts" :key="one.id" data-testid="receipt-row">
            <p class="split"><b>{{ t(`finance.receipts.kinds.${one.kind}`) }}</b><span :class="{ late: one.kind === 'RETURNED' }">{{ money(one.kind === 'RETURNED' ? -one.amount : one.amount, one.currency) }}</span></p>
            <p class="quiet">{{ [dayText(one.on, locale), t(`finance.methods.${one.method}`), one.reference, one.reason].filter(Boolean).join(' · ') }}</p>
            <p v-if="one.parts.length" class="quiet">{{ one.parts.map((part) => `${labelOf(part.instalmentId)}: ${money(part.amount, one.currency)}`).join(' · ') }}</p>
            <p v-if="one.kind === 'RECEIVED' && one.unallocated > 0" class="quiet">{{ t('finance.notSpread', { amount: money(one.unallocated, one.currency) }) }}</p>
            <p v-if="one.repeated" class="late">{{ t('finance.repeated') }}</p>
            <p v-if="one.kind === 'RECEIVED' && returnable(one) > 0" class="acts"><button type="button" class="btn btn-ghost btn-sm" :disabled="busy" data-testid="receipt-return" @click="openDialog('return', one)">{{ t('finance.receipts.return') }}</button></p>
          </li>
        </ul>
        <p class="acts"><button type="button" class="btn btn-primary btn-sm" :disabled="busy" data-testid="receipt-new" @click="openDialog('receipt')">{{ t('finance.receipts.add') }}</button></p>
      </section>

      <section class="card" data-testid="finance-costs">
        <h2>{{ t('finance.costs.title') }}</h2>
        <p v-if="!desk.costs.items.length" class="quiet">{{ t('finance.costs.none') }}</p>
        <ul v-else>
          <li v-for="one in desk.costs.items" :key="one.id" data-testid="cost-row">
            <p class="split"><b>{{ [one.name, one.vendorName !== one.name && one.vendorName].filter(Boolean).join(' · ') }}</b><span>{{ money(one.agreed, desk.costs.currency) }}</span></p>
            <p :class="one.overdue && !one.clientPays ? 'late' : 'quiet'">{{ [t('finance.partly', { paid: money(one.paid, desk.costs.currency), left: money(one.left, desk.costs.currency) }), one.dueDate && t('finance.dueOn', { date: dayText(one.dueDate, locale) }), one.responsible].filter(Boolean).join(' · ') }}</p>
            <label class="tick"><input type="checkbox" :checked="one.clientPays" :disabled="busy" data-testid="cost-direct" @change="mark(one, { clientPays: $event.target.checked }, $event)" />{{ t('finance.costs.clientPays') }}</label>
            <label v-if="desk.costs.papers.length" class="paper">{{ t('finance.costs.paper') }}
              <select :value="one.documentId ?? ''" :disabled="busy" @change="mark(one, { documentId: $event.target.value || null })"><option value="">—</option><option v-for="paper in desk.costs.papers" :key="paper.id" :value="paper.id">{{ paper.title }}</option></select></label>
          </li>
        </ul>
        <template v-if="desk.costs.payouts.length">
          <h3>{{ t('finance.costs.payouts') }}</h3>
          <ul>
            <li v-for="one in desk.costs.payouts" :key="one.id" data-testid="payout-row">
              <p class="split"><span>{{ [dayText(one.paidOn, locale), t(`finance.methods.${one.method}`), one.reference].filter(Boolean).join(' · ') }}</span><b>{{ money(one.amount, one.currency) }}</b></p>
              <p class="quiet">{{ one.parts.map((part) => `${costName(part.costId)}: ${money(part.amount, one.currency)}`).join(' · ') }}</p>
              <p v-if="one.repeated" class="late">{{ t('finance.repeated') }}</p>
            </li>
          </ul>
        </template>
        <p class="acts">
          <button v-if="payable.some((one) => one.left > 0)" type="button" class="btn btn-primary btn-sm" :disabled="busy" data-testid="payout-new" @click="openDialog('payout')">{{ t('finance.costs.pay') }}</button>
          <RouterLink class="btn btn-ghost btn-sm" :to="{ path: `/${locale}/dashboard/events/budget`, query: route.query }">{{ t('finance.costs.add') }}</RouterLink>
        </p>
      </section>

      <section class="card" data-testid="finance-papers">
        <h2>{{ t('finance.papers.title') }}</h2>
        <PaperList :documents="desk.documents" may-edit :busy="busy" @open="openPaper" @share="(one) => run(() => eventFinanceService.share(eventId, one.id, !one.shared))" @remove="removePaper" />
        <p v-if="!desk.clients.length" class="quiet">{{ t('finance.papers.noClient') }}</p>
        <p v-else class="acts"><button type="button" class="btn btn-ghost btn-sm" :disabled="busy" data-testid="invoice-new" @click="openDialog('invoice')">{{ t('finance.papers.add') }}</button></p>
      </section>

      <PriceDialog :open="dialog === 'price'" :latest="desk.prices[0]" :accepted="accepted" :failure="error" :saving="busy" @close="dialog = ''" @save="(price) => save(() => eventFinanceService.price(eventId, price))" />
      <PlanDialog :open="dialog === 'plan'" :instalments="client.instalments" :total="accepted?.total" :currency="accepted?.currency" :failure="error" :saving="busy" @close="dialog = ''" @save="(lines) => save(() => eventFinanceService.plan(eventId, lines))" />
      <MoneyDialog v-bind="money_" :open="['receipt', 'return', 'payout'].includes(dialog)" :repeated="confirming" :failure="error" :saving="busy" @close="dialog = ''" @save="saveMoney" />
      <InvoiceDialog :open="dialog === 'invoice'" :documents="desk.documents" :clients="desk.clients" :currency="accepted?.currency" :failure="error" :saving="busy" @close="dialog = ''" @save="(details, file) => save(() => eventFinanceService.attach(eventId, details, file))" />
    </template>
  </div>
</template>

<script setup>
/** An event's money for its agency: the price, what the client pays, what the vendors are paid, and what stays (AG-92 to AG-97). */
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute } from 'vue-router'
import InstalmentList from '@/components/finance/InstalmentList.vue'
import InvoiceDialog from '@/components/finance/InvoiceDialog.vue'
import MoneyDialog from '@/components/finance/MoneyDialog.vue'
import PaperList from '@/components/finance/PaperList.vue'
import PlanDialog from '@/components/finance/PlanDialog.vue'
import PriceDialog from '@/components/finance/PriceDialog.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { dayText, momentText } from '@/composables/useAdminNames'
import { useAuthUser } from '@/composables/useAuthUser'
import { confirmDialog } from '@/composables/useConfirm'
import { sumOf, useFinance } from '@/composables/useFinance'
import { saveBlob } from '@/composables/useGuestImport'
import { eventFinanceService } from '@/services/eventFinance.service'

const { t, locale } = useI18n()
const route = useRoute()
const eventId = useAuthUser().eventId.value

const desk = ref(null)
const { busy, error, refused, run, clear, money } = useFinance((data) => { desk.value = data })
const dialog = ref('')
const returning = ref(null)
const confirming = ref(false)
const allPrices = ref(false)
const acceptedBy = ref('')

const client = computed(() => desk.value.client)
const accepted = computed(() => desk.value.prices.find((one) => one.state === 'ACCEPTED') ?? null)
const shownPrices = computed(() => (allPrices.value ? desk.value.prices : desk.value.prices.filter((one) => one.state !== 'REPLACED')))
const planned = computed(() => sumOf(client.value.instalments.filter((one) => one.state !== 'CANCELLED').map((one) => one.amount)))
const payable = computed(() => desk.value.costs.items.filter((one) => !one.clientPays))
const labelOf = (id) => client.value.instalments.find((one) => one.id === id)?.label ?? ''
const costName = (id) => desk.value.costs.items.find((one) => one.id === id)?.name ?? ''
const returnsOf = (one) => desk.value.receipts.filter((other) => other.originalId === one.id)
const returnable = (one) => sumOf([one.amount, ...returnsOf(one).map((other) => -other.amount)])

const FIGURES = ['sold', 'calledOff', 'cost', 'margin', 'received', 'returned', 'paidOut', 'cash', 'clientDue', 'clientLater', 'vendorsDue', 'vendorsLater']
const shownFigures = (one) => FIGURES.filter((key) => !['calledOff', 'returned'].includes(key) || one[key] !== 0)
const priceParts = (one) => t('finance.price.sum', { services: money(one.services, one.currency), total: money(one.total, one.currency),
  fee: one.feeKind === 'PERCENT' ? t('finance.price.percentOf', { percent: one.percent, base: money(one.base, one.currency), fee: money(one.fee, one.currency) }) : money(one.fee, one.currency) })

onMounted(() => run(() => eventFinanceService.desk(eventId)))

function openDialog(name, receipt = null) {
  clear()
  confirming.value = false
  returning.value = receipt
  dialog.value = name
}

async function save(ask) {
  const done = await run(ask)
  if (done) dialog.value = ''
  return done
}

/** What the money dialog is asked with: a receipt, money given back, or a transfer to vendors. */
const money_ = computed(() => {
  if (dialog.value === 'payout') {
    const currency = desk.value.costs.currency || 'MKD'
    return { title: t('finance.costs.pay'), note: t('finance.costs.payNote'), currencies: [currency], whole: true, partsTitle: t('finance.costs.for'),
      targets: payable.value.map((one) => ({ id: one.id, label: one.name, left: one.left, currency })) }
  }
  if (returning.value) {
    const from = returning.value
    return { title: t('finance.receipts.return'), note: t('finance.receipts.returnNote', { amount: money(returnable(from), from.currency) }), currencies: [from.currency], needsReason: true }
  }
  const currency = accepted.value?.currency ?? desk.value.prices[0]?.currency
  return { title: t('finance.receipts.add'), note: t('finance.receipts.note'), currencies: currency === 'EUR' ? ['EUR', 'MKD'] : ['MKD', 'EUR'], partsTitle: t('finance.receipts.for'),
    targets: client.value.instalments }
})

async function saveMoney({ parts, currency, on, ...given }) {
  const ofPlan = parts.map(({ id, amount }) => ({ instalmentId: id, amount }))
  await save(() => {
    if (dialog.value === 'payout') return eventFinanceService.pay(eventId, { ...given, paidOn: on, parts: parts.map(({ id, amount }) => ({ costId: id, amount })) })
    if (returning.value) return eventFinanceService.giveBack(eventId, returning.value.id, { ...given, on, parts: [] })
    return eventFinanceService.receive(eventId, { ...given, currency, on, parts: ofPlan })
  })
  if (refused.value === 'reference.repeated') confirming.value = true
}

async function acceptPrice(price) {
  if (!await confirmDialog(t('finance.price.confirm', { name: acceptedBy.value, total: money(price.total, price.currency) }), { confirmLabel: t('common.confirm') })) return
  if (await run(() => eventFinanceService.accept(eventId, price.version, acceptedBy.value))) acceptedBy.value = ''
}

async function mark(cost, change, event) {
  const next = { clientPays: cost.clientPays, documentId: cost.documentId, ...change }
  const done = await run(() => eventFinanceService.mark(eventId, cost.id, next.clientPays, next.documentId))
  // A refused tick goes back to what the server has.
  if (!done && event) event.target.checked = cost.clientPays
}

const openPaper = (paper) => run(() => eventFinanceService.file(eventId, paper.id), (blob) => saveBlob(blob, paper.fileName))
async function removePaper(paper) {
  if (await confirmDialog(t('finance.papers.confirmDelete', { number: paper.number }), { danger: true, confirmLabel: t('common.delete') })) await run(() => eventFinanceService.remove(eventId, paper.id))
}
</script>

<style scoped src="../../components/finance/finance-lists.css"></style>
<style scoped>
.finance { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
.card { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; padding: 18px; border: 1px solid var(--line, #ddd); border-radius: 16px; background: var(--card); }
h2, h3 { margin: 0; overflow-wrap: anywhere; }
h2 { font-size: 18px; }
h3 { font-size: 16px; }
dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 130px), 1fr)); gap: 12px; margin: 0; }
dt { color: var(--ink-3); font-size: 14px; }
dd { margin: 2px 0 0; font-size: 18px; font-weight: 600; }
dd.late { font-size: 18px; }
dd small { margin-left: 6px; color: var(--ink-3); }
.accept { display: flex; flex-wrap: wrap; align-items: end; gap: 10px; }
.accept label, .paper { display: grid; gap: 4px; max-width: 100%; font-size: 14px; }
.accept input, .paper select { min-height: 44px; max-width: 100%; padding: 8px 12px; border: 1px solid var(--line, #cfcfc4); border-radius: 10px; background: var(--card); color: inherit; font: inherit; font-size: 16px; }
.tick { display: flex; align-items: center; gap: 10px; min-height: 40px; font-size: 14px; }
</style>
