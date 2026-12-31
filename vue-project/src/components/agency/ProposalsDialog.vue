<template>
  <BaseModal :open="Boolean(lead)" :title="t('offers.title', { name: lead?.name })" @close="$emit('close')">
    <div class="offers">
      <p v-if="error" class="err" role="alert">{{ error }}</p>

      <template v-if="!editing">
        <p v-if="offers && !offers.length" class="quiet">{{ t('offers.none') }}</p>
        <button v-if="mayWrite && offers && !offers.length" type="button" class="dialog-btn dialog-btn--main start" data-testid="offer-new" @click="edit(null)">{{ t('offers.new') }}</button>
        <ol v-if="offers?.length">
          <li v-for="offer in offers" :key="offer.id" data-testid="offer">
            <p class="row"><b>{{ t('offers.version', { n: offer.version }) }}</b><span :class="['state', offer.status]">{{ t(`offers.status.${offer.status}`) }}</span></p>
            <p v-if="offer.title">{{ offer.title }}</p>
            <p v-if="offer.agencyFee != null" class="sum">{{ money(offer.agencyFee, offer.currency) }}</p>
            <p v-if="offer.totals?.cost > 0" class="quiet">{{ t('offers.cost') }}: {{ money(offer.totals.cost, offer.currency) }} · {{ t('offers.inside') }}</p>
            <p v-if="offer.validUntil" class="quiet">{{ t('offers.validUntil') }}: {{ dayText(offer.validUntil, locale) }}</p>
            <p v-if="offer.decidedAt" class="quiet" data-testid="offer-answer">{{ t(offer.status === 'ACCEPTED' ? 'clientSpace.acceptedBy' : 'clientSpace.returnedBy', { name: offer.decidedBy || t('contracts.former'), at: momentText(offer.decidedAt, locale) }) }}</p>
            <p v-if="offer.decisionComment" class="said">{{ offer.decisionComment }}</p>
            <p class="acts">
              <template v-if="offer.agencyFee != null">
                <button type="button" class="dialog-btn" :disabled="busy" @click="paper(offer, true)">{{ t('offers.preview') }}</button>
                <button type="button" class="dialog-btn" :disabled="busy" @click="paper(offer, false)">{{ t('offers.download') }}</button>
              </template>
              <button v-if="mayWrite && mayChange(offer)" type="button" class="dialog-btn" :disabled="busy" :data-testid="`offer-edit-${offer.version}`" @click="edit(offer)">{{ t(offer.status === 'DRAFT' ? 'offers.edit' : 'offers.next') }}</button>
              <template v-if="mayWrite && offer.status === 'DRAFT'">
                <button type="button" class="dialog-btn dialog-btn--main" :disabled="busy" data-testid="offer-send" @click="given(offer)">{{ t('offers.send') }}</button>
                <button type="button" class="dialog-btn" :disabled="busy" @click="discard(offer)">{{ t('offers.discard') }}</button>
              </template>
            </p>
          </li>
        </ol>
      </template>

      <form v-else id="offer-form" class="form" novalidate @submit.prevent="save">
        <p v-if="following" class="quiet wide">{{ t('offers.nextNote', { n: following }) }}</p>
        <label class="wide"><span>{{ t('offers.name') }}</span><input v-model="form.title" type="text" maxlength="200" :disabled="busy" data-testid="offer-title" /></label>
        <label class="wide"><span>{{ t('offers.scope') }}</span><textarea v-model="form.scope" rows="3" maxlength="8000" :disabled="busy"></textarea></label>
        <label><span>{{ t('offers.currency') }}</span><select v-model="form.currency" :disabled="busy"><option v-for="one in currencies" :key="one" :value="one">{{ one }}</option></select></label>
        <label><span>{{ t('offers.lang') }}</span><select v-model="form.lang" :disabled="busy"><option v-for="(name, code) in LANGUAGES" :key="code" :value="code">{{ name }}</option></select></label>
        <label><span>{{ t('offers.validUntil') }}</span><input v-model="form.validUntil" type="date" :min="localToday()" :disabled="busy" /></label>
        <label><span>{{ t('offers.discount') }}</span><input v-model="form.discountPercent" type="number" min="0" max="100" step="0.01" inputmode="decimal" :disabled="busy" data-testid="offer-discount" /></label>

        <fieldset v-for="(line, index) in form.lines" :key="line.key" class="wide line" :disabled="busy" data-testid="offer-line">
          <legend>{{ t('offers.line', { n: index + 1 }) }}</legend>
          <label class="wide"><span>{{ t('offers.lineName') }}</span><input v-model="line.name" type="text" maxlength="200" /></label>
          <label class="wide"><span>{{ t('offers.lineDescription') }}</span><input v-model="line.description" type="text" maxlength="1000" /></label>
          <label><span>{{ t('offers.quantity') }}</span><input v-model="line.quantity" type="number" min="0.01" step="0.01" inputmode="decimal" /></label>
          <label><span>{{ t('offers.price') }}</span><input v-model="line.unitPrice" type="number" min="0" step="0.01" inputmode="decimal" /></label>
          <label class="wide"><span>{{ t('offers.unitCost') }}</span><input v-model="line.unitCost" type="number" min="0" step="0.01" inputmode="decimal" /><small>{{ t('offers.unitCostHint') }}</small></label>
          <label class="wide tick"><input v-model="line.extra" type="checkbox" />{{ t('offers.extra') }}</label>
          <p class="wide row"><b>{{ totals?.lines?.[index] != null ? money(totals.lines[index], form.currency) : '' }}</b>
            <button type="button" class="dialog-btn" @click="form.lines.splice(index, 1)">{{ t('offers.removeLine') }}</button></p>
        </fieldset>
        <p class="wide"><button type="button" class="dialog-btn" :disabled="busy || form.lines.length >= 100" data-testid="offer-add-line" @click="form.lines.push(blank())">+ {{ t('offers.addLine') }}</button></p>

        <dl v-if="totals" class="wide totals" aria-live="polite" data-testid="offer-totals">
          <template v-for="row in sums" :key="row.key"><dt :class="row.key">{{ t(`offers.${row.key}`) }}</dt><dd :class="row.key">{{ money(row.value, form.currency) }}</dd></template>
        </dl>
        <label class="wide"><span>{{ t('offers.terms') }}</span><textarea v-model="form.terms" rows="4" maxlength="8000" :disabled="busy"></textarea></label>
      </form>
    </div>
    <template v-if="editing" #footer>
      <button type="button" class="dialog-btn" :disabled="busy" @click="editing = false">{{ t('common.cancel') }}</button>
      <button type="submit" form="offer-form" class="dialog-btn dialog-btn--main" :disabled="busy" data-testid="offer-save">{{ t('offers.save') }}</button>
    </template>
  </BaseModal>
</template>

<script setup>
/** The offers for one request: written line by line, given to the client, and followed by further versions (AG-70). */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import { dayText, momentText } from '@/composables/useAdminNames'
import { confirmDialog } from '@/composables/useConfirm'
import { saveBlob } from '@/composables/useGuestImport'
import { localToday } from '@/composables/useLeadPipeline'
import { getErrorMessage } from '@/services/apiError'
import { crmService } from '@/services/crm.service'
import { formatMoney } from '@/utils/agencyFormat.js'

const LANGUAGES = { mk: 'Македонски', en: 'English', sq: 'Shqip' }

const props = defineProps({
  /** The request the offers are for; null closes the dialog. */
  lead: { type: Object, default: null },
  /** May change clients and sees the amounts. */
  mayWrite: { type: Boolean, default: false },
  currency: { type: String, default: 'MKD' },
})
const emit = defineEmits(['close', 'changed'])
const { t, locale } = useI18n()

const offers = ref(null)
const error = ref('')
const busy = ref(false)
const editing = ref(false)
/** The offer being changed; null while the first one is written. */
const base = ref(null)
const totals = ref(null)
const form = reactive({ title: '', scope: '', currency: 'MKD', lang: 'mk', validUntil: '', discountPercent: '', terms: '', lines: [] })

const closed = computed(() => ['WON', 'LOST'].includes(props.lead?.stage))
const mayWrite = computed(() => props.mayWrite && !closed.value)
const following = computed(() => (base.value && base.value.status !== 'DRAFT' ? base.value.version : 0))
const currencies = computed(() => [...new Set([props.currency, 'MKD', 'EUR', 'ALL', form.currency])])
const money = (amount, currency) => formatMoney(amount, currency, locale.value)
const sums = computed(() => ['subtotal', 'discountSum', 'discounted', 'extras', 'total', 'cost']
  .map((key) => ({ key, value: key === 'discountSum' ? -totals.value.discount : totals.value[key] }))
  .filter(({ key, value }) => key === 'total' || (value && (key !== 'subtotal' || totals.value.discount || totals.value.extras)
    && (key !== 'discounted' || totals.value.discount))))

/** A draft goes on as it is; of the rest only the newest is followed by another version. */
const mayChange = (offer) => offer.id === offers.value[0].id && offer.status !== 'ACCEPTED'

let keys = 0
const blank = () => ({ key: ++keys, name: '', description: '', quantity: 1, unitPrice: '', unitCost: '', extra: false })
const orNull = (value) => (value === '' || value == null ? null : value)
const written = (line) => ({
  name: line.name.trim(), description: line.description?.trim() || null, quantity: orNull(line.quantity),
  unitPrice: orNull(line.unitPrice), unitCost: orNull(line.unitCost), extra: line.extra,
})

async function load() {
  const id = props.lead?.id
  try {
    const answer = await crmService.proposalsFor(id)
    if (id === props.lead?.id) offers.value = answer?.data ?? []
  } catch (failure) {
    if (id === props.lead?.id) error.value = getErrorMessage(failure)
  }
}

watch(() => props.lead?.id, (id) => {
  offers.value = null
  editing.value = false
  error.value = ''
  if (id) load()
}, { immediate: true })

function edit(offer) {
  base.value = offer
  error.value = ''
  totals.value = offer?.totals ?? null
  Object.assign(form, {
    title: offer?.title ?? '', scope: offer?.scope ?? '', currency: offer?.currency ?? props.currency,
    lang: offer?.lang ?? (locale.value in LANGUAGES ? locale.value : 'mk'), terms: offer?.terms ?? '',
    validUntil: offer?.validUntil >= localToday() ? offer.validUntil : '', discountPercent: offer?.discountPercent || '',
    lines: offer?.lines?.length
      ? offer.lines.map((line) => ({ ...line, key: ++keys, description: line.description ?? '', unitCost: line.unitCost ?? '' }))
      : [blank()],
  })
  editing.value = true
}

/** The sums are the server's, so the screen and the document cannot say two things. */
let asking = 0
let waiting = null
watch(() => (editing.value ? JSON.stringify([form.lines.map(written), form.discountPercent]) : ''), (now) => {
  clearTimeout(waiting)
  const turn = ++asking
  if (!now) return
  waiting = setTimeout(async () => {
    try {
      const lines = form.lines.map((line) => ({ ...written(line), name: line.name.trim() || '-', quantity: Number(line.quantity) || 1, unitPrice: Number(line.unitPrice) || 0 }))
      const answer = await crmService.proposalTotals({ lines, discountPercent: orNull(form.discountPercent) })
      if (turn === asking) totals.value = answer?.data ?? null
    } catch {
      if (turn === asking) totals.value = null
    }
  }, 300)
})

async function run(action) {
  busy.value = true
  error.value = ''
  try {
    await action()
    return true
  } catch (failure) {
    error.value = getErrorMessage(failure)
    return false
  } finally {
    busy.value = false
  }
}

async function save() {
  const lines = form.lines.filter((line) => line.name.trim() || line.unitPrice !== '' || line.unitCost !== '')
  if (lines.some((line) => !line.name.trim() || !(Number(line.quantity) > 0) || line.unitPrice === '' || !(Number(line.unitPrice) >= 0))) {
    error.value = t('offers.lineIncomplete')
    return
  }
  const body = {
    title: form.title.trim() || null, scope: form.scope.trim() || null, currency: form.currency, lang: form.lang,
    validUntil: form.validUntil || null, discountPercent: orNull(form.discountPercent), terms: form.terms.trim() || null,
    lines: lines.map(written), plannedBudget: base.value?.plannedBudget ?? null, blueprintId: base.value?.blueprintId ?? null,
  }
  const saved = await run(() => (base.value ? crmService.changeProposal(base.value.id, body) : crmService.createProposal(props.lead.id, body)))
  if (!saved) return
  editing.value = false
  await load()
}

async function given(offer) {
  if (!(await confirmDialog(t('offers.confirmSend'), { confirmLabel: t('offers.send') }))) return
  if (await run(() => crmService.sendProposal(offer.id))) emit('changed')
  await load()
}

async function discard(offer) {
  if (!(await confirmDialog(t('offers.confirmDiscard'), { danger: true }))) return
  await run(() => crmService.discardProposal(offer.id))
  await load()
}

async function paper(offer, look) {
  // Opened before the wait: a window opened after it is blocked by the browser.
  const tab = look ? window.open('', '_blank') : null
  const done = await run(async () => {
    const file = await crmService.proposalPdf(offer.id)
    if (!tab) return saveBlob(file, `ponuda-v${offer.version}.pdf`)
    const href = URL.createObjectURL(file)
    tab.location.href = href
    setTimeout(() => URL.revokeObjectURL(href), 60000)
  })
  if (!done) tab?.close()
}
</script>

<style scoped>
.said { padding-left: 12px; border-left: 3px solid var(--line, #ddd); white-space: pre-line; overflow-wrap: anywhere; }
.offers { display: grid; gap: 14px; color: var(--ink); }
.offers p { margin: 0; overflow-wrap: anywhere; }
.quiet, small { color: var(--ink-3); font-size: 13.5px; }
.start { justify-self: start; }
.err { color: var(--error); font-size: 14px; font-weight: 600; }
.row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
.state { padding: 2px 10px; border: 1px solid var(--line); border-radius: 999px; font-size: 13px; font-weight: 600; }
.state.SENT, .state.ACCEPTED { border-color: var(--ivy); color: var(--ivy); }
.sum { font-size: 18px; font-weight: 700; }
.acts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 6px !important; }
ol { display: grid; gap: 12px; margin: 0; padding: 0; list-style: none; }
li { display: grid; gap: 4px; padding: 12px; border: 1px solid var(--line); border-radius: 10px; }
.form, .line { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.line { min-width: 0; margin: 0; padding: 12px; border: 1px solid var(--line); border-radius: 10px; }
.line legend { padding: 0 6px; font-weight: 700; font-size: 14px; }
.wide { grid-column: 1 / -1; }
.form label { display: grid; align-content: start; }
.form label > span { margin-bottom: 6px; font-weight: 600; font-size: 14px; }
.form input, .form select, .form textarea { width: 100%; min-width: 0; min-height: 44px; padding: 0 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--card); color: inherit; font: inherit; font-size: 16px; }
.form textarea { padding: 10px 12px; resize: vertical; }
.form .tick { display: flex; align-items: center; gap: 10px; min-height: 44px; }
.form .tick input { flex: none; width: 20px; min-height: 20px; height: 20px; }
.totals { display: grid; grid-template-columns: 1fr auto; gap: 6px 16px; margin: 0; padding: 12px; border: 1px solid var(--line); border-radius: 10px; }
.totals dd { margin: 0; text-align: right; }
.totals .total { font-size: 18px; font-weight: 700; }
.totals .cost { color: var(--ink-3); font-size: 13.5px; }
.dialog-btn { min-height: 44px; padding: 0 18px; border: 1px solid var(--line); border-radius: 999px; background: transparent; color: inherit; font: inherit; font-weight: 600; cursor: pointer; }
.dialog-btn--main { border-color: var(--brand); background: var(--brand); color: var(--on-ivy); }
.dialog-btn:disabled { opacity: 0.6; cursor: default; }
</style>
