<template>
  <section v-if="books || error" class="job-card" data-testid="job-money">
    <h2>{{ t('jobMoney.title') }}</h2>
    <p v-if="error && !dialog" class="error" role="alert">{{ error }}</p>
    <template v-if="books">
      <p class="muted">{{ t('jobMoney.private') }}</p>

      <form v-if="form?.what === 'deal'" class="fields" novalidate @submit.prevent="saveDeal">
        <div class="pair">
          <label>{{ t('jobMoney.buyer') }}<input v-model.trim="form.buyer" maxlength="200" data-testid="deal-buyer" /></label>
          <label v-if="!deal.fromOffer">{{ t('jobMoney.agreed') }}<input v-model="form.amount" type="number" min="0.01" step="0.01" inputmode="decimal" data-testid="deal-amount" /></label>
          <label v-if="!deal.fromOffer">{{ t('finance.currency') }}<select v-model="form.currency"><option v-for="one in ['MKD', 'EUR']" :key="one" :value="one">{{ one }}</option></select></label>
        </div>
        <p class="tools"><button type="submit" class="deal-btn deal-btn--main" :disabled="busy || !form.buyer" data-testid="deal-save">{{ t('common.save') }}</button><button type="button" class="deal-btn" @click="form = null">{{ t('common.cancel') }}</button></p>
      </form>
      <div v-else class="head">
        <p>{{ t('jobMoney.buyer') }}: <b>{{ deal.buyer || '—' }}</b> · {{ t('jobMoney.agreed') }}: <b>{{ deal.agreed == null ? t('jobMoney.noPrice') : money(deal.agreed, deal.currency) }}</b></p>
        <button type="button" class="deal-btn" :disabled="busy" data-testid="deal-edit" @click="form = { what: 'deal', buyer: deal.buyer ?? '', amount: deal.agreed ?? '', currency: deal.currency }">{{ t('common.edit') }}</button>
      </div>

      <div v-for="one in books.results" :key="one.currency" class="result" data-testid="money-result">
        <h3 v-if="books.results.length > 1">{{ one.currency }}</h3>
        <dl>
          <div v-for="key in shown(one)" :key="key"><dt>{{ t(`jobMoney.figures.${key}`) }}</dt><dd :class="{ error: one[key] < 0 }" :data-testid="`money-${key}`">{{ money(one[key], one.currency) }}</dd></div>
        </dl>
      </div>
      <p v-if="books.results.length > 1" class="muted">{{ t('jobMoney.apart') }}</p>
      <p v-if="books.reported > 0" class="changed" role="status" data-testid="money-reported">{{ t('jobMoney.reported', { amount: money(books.reported, deal.currency) }) }}</p>

      <div v-if="deal.cancelled" class="changed calledoff" data-testid="money-cancelled">
        <p>{{ t('deals.cancelledBecause', { reason: deal.cancelledBecause || '—' }) }}</p>
        <p>{{ t('jobMoney.fee', { fee: money(deal.fee ?? 0, deal.currency), amount: money(books.toReview, deal.currency) }) }}</p>
        <p v-if="deal.terms" class="words">{{ t('jobMoney.terms') }}: {{ deal.terms }}</p>
        <p v-if="books.decision" data-testid="money-decision"><b>{{ t('jobMoney.decided', { amount: money(books.decision.giveBack, deal.currency), name: books.decision.by, when: momentText(books.decision.at, locale) }) }}</b> {{ books.decision.note }}</p>
        <p>{{ t('jobMoney.notAutomatic') }}</p>
        <form v-if="form?.what === 'decision'" class="fields" novalidate @submit.prevent="saveDecision">
          <label>{{ t('jobMoney.giveBack') }} ({{ deal.currency }})<input v-model="form.giveBack" type="number" min="0" step="0.01" inputmode="decimal" data-testid="decision-amount" /></label>
          <label>{{ t('jobMoney.why') }}<textarea v-model.trim="form.note" rows="2" maxlength="500" data-testid="decision-note"></textarea></label>
          <p class="tools"><button type="submit" class="deal-btn deal-btn--main" :disabled="busy || !form.note || form.giveBack === ''" data-testid="decision-save">{{ t('common.save') }}</button><button type="button" class="deal-btn" @click="form = null">{{ t('common.cancel') }}</button></p>
        </form>
        <button v-else type="button" class="deal-btn" :disabled="busy" data-testid="decision-new" @click="form = { what: 'decision', giveBack: books.decision?.giveBack ?? books.toReview, note: '' }">{{ t('jobMoney.decide') }}</button>
      </div>

      <h3>{{ t('finance.plan.title') }}</h3>
      <InstalmentList :instalments="books.plan" />
      <p v-if="!books.plan.length" class="muted">{{ t('jobMoney.noPlan') }}</p>
      <p v-if="deal.agreed != null && !deal.cancelled" class="tools"><button type="button" class="deal-btn" :disabled="busy" data-testid="job-plan" @click="open('plan')">{{ t(books.plan.length ? 'finance.plan.edit' : 'finance.plan.make') }}</button></p>

      <h3>{{ t('jobMoney.payments') }}</h3>
      <ul v-if="books.payments.length" class="rows">
        <li v-for="one in books.payments" :key="one.id" data-testid="job-payment">
          <p class="head"><b>{{ t(`finance.receipts.kinds.${one.kind}`) }}</b><span>{{ money(one.kind === 'RETURNED' ? -one.amount : one.amount, one.currency) }}</span></p>
          <p class="muted">{{ [dayText(one.on, locale), t(`finance.methods.${one.method}`), one.reference, one.reason, one.by].filter(Boolean).join(' · ') }}</p>
          <p v-if="one.repeated" class="error">{{ t('finance.repeated') }}</p>
          <p v-if="one.kind === 'RECEIVED' && returnable(one) > 0" class="tools"><button type="button" class="deal-btn" :disabled="busy" data-testid="job-return" @click="open('return', one)">{{ t('finance.receipts.return') }}</button></p>
        </li>
      </ul>
      <p v-else class="muted">{{ t('finance.receipts.none') }}</p>
      <p class="tools"><button type="button" class="deal-btn deal-btn--main" :disabled="busy" data-testid="job-receive" @click="open('receive')">{{ t('finance.receipts.add') }}</button></p>

      <h3>{{ t('jobMoney.costs') }}</h3>
      <ul v-if="books.costs.length" class="rows">
        <li v-for="one in books.costs" :key="one.id" data-testid="job-cost">
          <p class="head"><b>{{ one.name }}</b><span>{{ money(one.amount, one.currency) }}</span></p>
          <p class="muted">{{ t(`jobMoney.costKinds.${one.kind}`) }} · {{ t('jobMoney.costPaid', { amount: money(one.paid, one.currency) }) }}</p>
          <p class="tools"><button type="button" class="deal-btn" :disabled="busy" @click="form = { what: 'cost', ...one }">{{ t('common.edit') }}</button><button type="button" class="deal-btn deal-btn--quiet" :disabled="busy" @click="dropCost(one)">{{ t('common.delete') }}</button></p>
        </li>
      </ul>
      <form v-if="form?.what === 'cost'" class="fields" novalidate data-testid="cost-form" @submit.prevent="saveCost">
        <div class="pair">
          <label>{{ t('jobMoney.costName') }}<input v-model.trim="form.name" maxlength="160" data-testid="cost-name" /></label>
          <label>{{ t('finance.papers.kind') }}<select v-model="form.kind"><option v-for="one in COSTS" :key="one" :value="one">{{ t(`jobMoney.costKinds.${one}`) }}</option></select></label>
          <label>{{ t('finance.amount') }}<input v-model="form.amount" type="number" min="0.01" step="0.01" inputmode="decimal" data-testid="cost-amount" /></label>
          <label>{{ t('jobMoney.paidOfIt') }}<input v-model="form.paid" type="number" min="0" step="0.01" inputmode="decimal" data-testid="cost-paid" /></label>
          <label>{{ t('finance.currency') }}<select v-model="form.currency"><option v-for="one in ['MKD', 'EUR']" :key="one" :value="one">{{ one }}</option></select></label>
        </div>
        <p class="tools"><button type="submit" class="deal-btn deal-btn--main" :disabled="busy || !form.name || !(form.amount > 0)" data-testid="cost-save">{{ t('common.save') }}</button><button type="button" class="deal-btn" @click="form = null">{{ t('common.cancel') }}</button></p>
      </form>
      <p v-else class="tools"><button type="button" class="deal-btn" :disabled="busy" data-testid="cost-new" @click="form = { what: 'cost', id: newId(), name: '', kind: 'TRANSPORT', amount: '', paid: '', currency: deal.currency }">{{ t('jobMoney.addCost') }}</button></p>

      <h3>{{ t('finance.papers.title') }}</h3>
      <PaperList :documents="books.documents" may-edit :busy="busy" @open="openPaper" @share="(one) => run(() => jobMoneyService.share(bookingId, one.id, !one.shared))" @remove="removePaper" />
      <p class="tools"><button type="button" class="deal-btn" :disabled="busy" data-testid="invoice-new" @click="open('invoice')">{{ t('finance.papers.add') }}</button></p>

      <PlanDialog :open="dialog === 'plan'" removable :instalments="books.plan" :total="deal.agreed ?? 0" :currency="deal.currency" :failure="error" :saving="busy" @close="dialog = ''" @save="savePlan" />
      <MoneyDialog v-bind="asked" :open="['receive', 'return'].includes(dialog)" :repeated="confirming" :failure="error" :saving="busy" @close="dialog = ''" @save="saveMoney" />
      <InvoiceDialog :open="dialog === 'invoice'" :documents="books.documents" :issuer="issuer" :buyer="deal.buyer ?? ''" :currency="deal.currency" :failure="error" :saving="busy" @close="dialog = ''" @save="(details, file) => save(() => jobMoneyService.attach(bookingId, details, file))" />
    </template>
  </section>
</template>

<script setup>
/** The vendor's own books for one job (VD-57 to VD-60). The customer and the agency see only the plan and an invoice shared with them. */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import InstalmentList from '@/components/finance/InstalmentList.vue'
import InvoiceDialog from '@/components/finance/InvoiceDialog.vue'
import MoneyDialog from '@/components/finance/MoneyDialog.vue'
import PaperList from '@/components/finance/PaperList.vue'
import PlanDialog from '@/components/finance/PlanDialog.vue'
import { dayText, momentText } from '@/composables/useAdminNames'
import { confirmDialog } from '@/composables/useConfirm'
import { sumOf, useFinance } from '@/composables/useFinance'
import { saveBlob } from '@/composables/useGuestImport'
import { jobMoneyService } from '@/services/jobMoney.service'

const COSTS = ['TRANSPORT', 'PERSON', 'MATERIAL', 'RENTAL', 'OTHER']
const props = defineProps({
  bookingId: { type: String, required: true },
  issuer: { type: String, default: '' },
})
const { t, locale } = useI18n()

const books = ref(null)
const { busy, error, refused, run, clear, money } = useFinance((data) => { books.value = data })
const dialog = ref('')
const form = ref(null)
const returning = ref(null)
const confirming = ref(false)
const deal = computed(() => books.value.deal)
const returnable = (one) => sumOf([one.amount, ...books.value.payments.filter((other) => other.originalId === one.id).map((other) => -other.amount)])
const newId = () => crypto.randomUUID()
const shown = (one) => ['received', 'returned', 'net', 'left', 'cost', 'difference', 'paidOut', 'cash'].filter((key) => one[key] != null && (!['returned', 'net'].includes(key) || one.returned > 0))

watch(() => props.bookingId, () => {
  books.value = null
  run(() => jobMoneyService.books(props.bookingId))
}, { immediate: true })

function open(name, payment = null) {
  clear()
  confirming.value = false
  returning.value = payment
  dialog.value = name
}

async function save(ask) {
  if (await run(ask)) {
    dialog.value = ''
    form.value = null
  }
}

const asked = computed(() => {
  if (returning.value) {
    const from = returning.value
    return { title: t('finance.receipts.return'), note: t('finance.receipts.returnNote', { amount: money(returnable(from), from.currency) }), currencies: [from.currency], needsReason: true }
  }
  const currency = books.value?.deal.currency
  return { title: t('finance.receipts.add'), note: t('finance.receipts.note'), currencies: currency === 'EUR' ? ['EUR', 'MKD'] : ['MKD', 'EUR'] }
})

async function saveMoney({ id, amount, currency, on, method, reference, reason, confirmed }) {
  await save(() => (returning.value ? jobMoneyService.giveBack(props.bookingId, returning.value.id, { id, amount, on, method, reference, reason })
    : jobMoneyService.receive(props.bookingId, { id, amount, currency, on, method, reference, confirmed })))
  if (refused.value === 'reference.repeated') confirming.value = true
}

const savePlan = (lines) => save(() => jobMoneyService.plan(props.bookingId, lines.map(({ label, dueDate, amount }) => ({ label, dueDate, amount }))))
const saveDeal = () => save(() => jobMoneyService.agree(props.bookingId, { buyer: form.value.buyer, amount: deal.value.fromOffer || form.value.amount === '' ? null : Number(form.value.amount), currency: form.value.currency }))
const saveDecision = () => save(() => jobMoneyService.decide(props.bookingId, Number(form.value.giveBack), form.value.note))
const saveCost = () => save(() => jobMoneyService.cost(props.bookingId, { id: form.value.id, kind: form.value.kind, name: form.value.name, amount: Number(form.value.amount), paid: Number(form.value.paid) || 0, currency: form.value.currency }))

async function dropCost(cost) {
  if (await confirmDialog(t('jobMoney.dropCost', { name: cost.name }), { danger: true, confirmLabel: t('common.delete') })) await run(() => jobMoneyService.dropCost(props.bookingId, cost.id))
}
const openPaper = (paper) => run(() => jobMoneyService.file(props.bookingId, paper.id), (blob) => saveBlob(blob, paper.fileName))
async function removePaper(paper) {
  if (await confirmDialog(t('finance.papers.confirmDelete', { number: paper.number }), { danger: true, confirmLabel: t('common.delete') })) await run(() => jobMoneyService.remove(props.bookingId, paper.id))
}
</script>

<style scoped src="./job.css"></style>
<style scoped src="@/components/deals/deals.css"></style>
<style scoped>
dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 130px), 1fr)); gap: 12px; margin: 0; }
dt { color: var(--ink-3); font-size: 14px; }
dd { margin: 2px 0 0; font-weight: 600; }
.rows { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; }
.rows li { display: grid; gap: 6px; padding: 12px; border: 1px solid var(--line); border-radius: 10px; }
.calledoff { display: grid; gap: 8px; justify-items: start; }
.calledoff .fields { width: 100%; }
</style>
