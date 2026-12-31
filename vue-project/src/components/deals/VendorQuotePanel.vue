<template>
  <section class="quote-panel" aria-labelledby="quote-panel-title" data-testid="vendor-quote-panel">
    <h3 id="quote-panel-title">{{ t('deals.quoteTitle') }}</h3>
    <p v-if="loading" class="quiet">{{ t('common.loading') }}</p>
    <p v-if="error" class="failed" role="alert">{{ error }}</p>

    <template v-if="!loading">
      <div v-if="latest && !editing" class="latest">
        <div class="latest__head">
          <strong>{{ latest.title || t('deals.quoteTitle') }}</strong>
          <span>{{ t(`deals.quoteStatus.${latest.status}`) }} · {{ t('quotes.version', { n: latest.version }) }}</span>
        </div>
        <OfferSheet :quote="latest" />
        <div v-if="offerPath" class="link">
          <p class="quiet">{{ t(latest.emailedAt ? 'deals.linkMailed' : 'deals.linkNotMailed') }}</p>
          <button type="button" class="deal-btn" data-testid="copy-offer-link" @click="copyLink">{{ t(copied ? 'vendorPortal.feed.copied' : 'deals.copyLink') }}</button>
        </div>
        <p v-if="latest.decisionNote" class="quiet" data-testid="decision-note">{{ t('deals.declinedBecause', { reason: latest.decisionNote }) }}</p>
      </div>

      <OfferVersions v-if="versions.length > 1 && !editing" :given="versions" />

      <BookingCard v-if="booking" side="vendor" :booking="booking" :currency="latest?.currency" @changed="changed" />

      <HoldTerm v-if="mayHold" :quote="latest" :booking="booking" @changed="changed" />

      <button v-if="canWrite && !editing && loaded" type="button" class="deal-btn" data-testid="write-quote" @click="startEditing">
        {{ t(latest ? 'deals.newVersion' : 'deals.writeQuote') }}
      </button>

      <form v-if="editing" class="editor" novalidate @submit.prevent="showPreview">
        <template v-if="!preview">
        <label class="fld"><span>{{ t('deals.form.title') }}</span><input v-model.trim="draft.title" type="text" maxlength="200" data-testid="quote-name"></label>
        <ServicePicker :job="job" @use="fillFrom" />
        <fieldset v-for="(item, index) in draft.items" :key="item.key" class="line">
          <legend>{{ t('deals.form.item', { n: index + 1 }) }}</legend>
          <label class="fld line__what"><span>{{ t('deals.form.description') }}</span><input v-model.trim="item.description" type="text" maxlength="200" :data-testid="`item-description-${index}`"></label>
          <label class="fld"><span>{{ t('deals.form.quantity') }}</span><input v-model.number="item.quantity" type="number" min="0.01" step="any"></label>
          <label class="fld"><span>{{ t('deals.form.unit') }}</span><input v-model.trim="item.unit" type="text" maxlength="40" :placeholder="t('deals.form.unitHint')"></label>
          <label class="fld"><span>{{ t('deals.form.price') }}</span><input v-model.number="item.unitPrice" type="number" min="0" step="any" :data-testid="`item-price-${index}`"></label>
          <label class="check"><input v-model="item.optionalAddOn" type="checkbox"> {{ t('quotes.optional') }}</label>
          <button v-if="draft.items.length > 1" type="button" class="deal-btn deal-btn--quiet" @click="draft.items.splice(index, 1)">{{ t('common.remove') }}</button>
        </fieldset>
        <button type="button" :disabled="draft.items.length >= 50" class="deal-btn" @click="addItem">{{ t('deals.form.addItem') }}</button>
        <div class="pair">
          <label class="fld"><span>{{ t('deals.travel') }}</span><input v-model.number="draft.travelAmount" type="number" min="0" step="any" data-testid="quote-travel"><small v-if="travelByHand" class="failed">{{ t('servicePackage.byHand.TRAVEL') }}</small></label>
          <label class="fld"><span>{{ t('deals.discount') }}</span><input v-model.number="draft.discountAmount" type="number" min="0" step="any"></label>
          <label class="fld"><span>{{ t('deals.form.currency') }}</span><select v-model="draft.currency"><option value="MKD">MKD</option><option value="EUR">EUR</option></select></label>
          <label class="fld"><span>{{ t('quotes.deposit') }}</span><input v-model.number="draft.depositAmount" type="number" min="0" step="any"></label>
          <label class="fld"><span>{{ t('deals.form.startsAt') }}</span><input v-model="draft.startsAt" type="datetime-local" data-testid="quote-starts"></label>
          <label class="fld"><span>{{ t('deals.form.endsAt') }}</span><input v-model="draft.endsAt" type="datetime-local" :min="draft.startsAt" data-testid="quote-ends"></label>
          <label class="fld"><span>{{ t('deals.form.validUntil') }}</span><input v-model="draft.validUntil" type="date" :min="today"></label>
        </div>
        <label class="fld"><span>{{ t('deals.terms') }}</span><textarea v-model.trim="draft.terms" rows="3" maxlength="4000" :placeholder="t('deals.form.termsHint')"></textarea></label>
        <label class="fld"><span>{{ t('deals.form.note') }}</span><textarea v-model.trim="draft.note" rows="2" maxlength="2000"></textarea></label>
        </template>
        <template v-else>
          <p class="quiet">{{ t('deals.form.previewHint') }}</p>
          <strong>{{ preview.title }}</strong>
          <OfferSheet :quote="preview" />
        </template>
        <p v-if="invalid" class="failed" role="alert">{{ invalid }}</p>
        <div class="editor__actions">
          <button v-if="!preview" type="button" class="deal-btn" :disabled="sending" @click="editing = false">{{ t('common.cancel') }}</button>
          <button v-else type="button" class="deal-btn" :disabled="sending" @click="preview = null">{{ t('deals.form.backToEdit') }}</button>
          <button v-if="!preview" type="submit" class="deal-btn deal-btn--main" :disabled="sending" data-testid="preview-quote">{{ t('deals.form.preview') }}</button>
          <button v-else type="button" class="deal-btn deal-btn--main" :disabled="sending" data-testid="send-quote" @click="send">{{ t('deals.form.send') }}</button>
        </div>
      </form>
    </template>
  </section>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import HoldTerm from '@/components/deals/HoldTerm.vue'
import OfferVersions from '@/components/deals/OfferVersions.vue'
import OfferSheet from '@/components/deals/OfferSheet.vue'
import ServicePicker from '@/components/deals/ServicePicker.vue'
import BookingCard from '@/components/deals/BookingCard.vue'
import { bookingsService } from '@/services/bookings.service'
import { quotesService } from '@/services/quotes.service'
import { getErrorMessage } from '@/services/apiError'
import { fromLocalInput, toLocalInput } from '@/utils/localMoment'

/** The vendor's offer on one inquiry: write it, revise it, and the booking it became. */
const props = defineProps({
  inquiryId: { type: String, required: true },
  /** Staff may read the negotiation without being allowed to name a price. */
  mayWrite: { type: Boolean, default: true },
  /** Where a client without an account reads the offer; empty for everybody else. */
  offerPath: { type: String, default: '' },
  /** What the request says about the job: { day, city, guests }. */
  job: { type: Object, default: () => ({}) },
})
const emit = defineEmits(['changed'])

const { t, locale } = useI18n()
const copied = ref(false)

async function copyLink() {
  try {
    await navigator.clipboard.writeText(`${window.location.origin}/${locale.value}${props.offerPath}`)
    copied.value = true
  } catch {
    error.value = t('deals.copyFailed')
  }
}

const versions = ref([])
const booking = ref(null)
const loading = ref(true)
const loaded = ref(false)
const error = ref('')
const editing = ref(false)
const sending = ref(false)
const invalid = ref('')
const today = new Date().toLocaleDateString('sv-SE')

let nextKey = 0
const blankItem = () => ({ key: ++nextKey, description: '', quantity: 1, unit: '', unitPrice: '', optionalAddOn: false })
const draft = reactive({ title: '', note: '', items: [blankItem()], depositAmount: '', validUntil: '', travelAmount: '', discountAmount: '', currency: 'MKD', terms: '', startsAt: '', endsAt: '' })
/** The offer as the client will read it, with the server's own sums; null while it is being written. */
const preview = ref(null)

const latest = computed(() => versions.value[0] || null)
// What was accepted is an agreement; changing the price afterwards is not the vendor's alone to do.
const canWrite = computed(() => props.mayWrite && (latest.value?.status !== 'ACCEPTED' || ['CANCELLED', 'EXPIRED'].includes(booking.value?.stage)))

/** A live offer, or an accepted one the vendor has not confirmed yet. */
const mayHold = computed(() => props.mayWrite && loaded.value && !editing.value && !!latest.value
  && (latest.value.status === 'SENT' || (latest.value.status === 'ACCEPTED' && booking.value?.status === 'HELD')))

async function changed() {
  await load()
  emit('changed')
}

async function load() {
  const inquiryId = props.inquiryId
  loading.value = true
  loaded.value = false
  error.value = ''
  try {
    const [history, held] = await Promise.all([quotesService.history(inquiryId), bookingsService.forInquiry(inquiryId)])
    if (inquiryId !== props.inquiryId) return
    versions.value = history?.data ?? []
    booking.value = held?.data ?? null
    loaded.value = true
  } catch (failure) {
    if (inquiryId === props.inquiryId) error.value = getErrorMessage(failure)
  } finally {
    if (inquiryId === props.inquiryId) loading.value = false
  }
}

function startEditing() {
  const from = latest.value
  Object.assign(draft, {
    title: from?.title || '',
    note: from?.note || '',
    terms: from?.terms || '',
    travelAmount: Number(from?.travelAmount) || '',
    discountAmount: Number(from?.discountAmount) || '',
    currency: from?.currency || 'MKD',
    startsAt: toLocalInput(from?.startsAt),
    endsAt: toLocalInput(from?.endsAt),
    depositAmount: from?.depositAmount ?? '',
    validUntil: '',
    items: from?.items?.length
      ? from.items.map((item) => ({ ...blankItem(), description: item.description, quantity: Number(item.quantity), unit: item.unit || '', unitPrice: Number(item.unitPrice), optionalAddOn: item.optionalAddOn }))
      : [blankItem()],
  })
  invalid.value = ''
  preview.value = null
  travelByHand.value = false
  editing.value = true
}

/** The price list has none for this place, so the vendor writes it down, even if it is nothing. */
const travelByHand = ref(false)

/** A copy of the price list: after this the offer has a life of its own. */
function fillFrom({ items, currency, travel, travelByHand: byHand }) {
  const written = draft.items.filter((item) => item.description || item.unitPrice !== '')
  if (written.some((item) => item.unitPrice !== '') && draft.currency !== currency) {
    invalid.value = t('servicePackage.otherCurrency')
    return
  }
  invalid.value = ''
  draft.currency = currency
  draft.items = [...written, ...items.map((item) => ({ ...blankItem(), ...item }))].slice(0, 50)
  if (!draft.title) draft.title = items[0]?.description ?? ''
  if (travel != null) draft.travelAmount = Number(travel)
  travelByHand.value = byHand
}

function addItem() {
  draft.items.push(blankItem())
}

function problem() {
  if (!draft.title) return t('deals.form.titleMissing')
  if (draft.items.some((item) => !item.description || item.unitPrice === '' || item.unitPrice < 0 || !(item.quantity > 0))) return t('deals.form.itemMissing')
  if (travelByHand.value && draft.travelAmount === '') return t('servicePackage.byHand.TRAVEL')
  if (!draft.startsAt !== !draft.endsAt || (draft.startsAt && draft.endsAt <= draft.startsAt)) return t('deals.form.termWrong')
  return ''
}

const amount = (value) => (Number(value) > 0 ? Number(value) : null)

function body() {
  return {
    title: draft.title,
    note: draft.note || null,
    terms: draft.terms || null,
    items: draft.items.map(({ description, quantity, unit, unitPrice, optionalAddOn }) => ({ description, quantity, unit: unit || null, unitPrice, optionalAddOn })),
    travelAmount: amount(draft.travelAmount),
    discountAmount: amount(draft.discountAmount),
    depositAmount: amount(draft.depositAmount),
    currency: draft.currency,
    startsAt: fromLocalInput(draft.startsAt),
    endsAt: fromLocalInput(draft.endsAt),
    // Good until the end of that day where the vendor is, not from its midnight.
    expiresAt: draft.validUntil ? new Date(`${draft.validUntil}T23:59:59`).toISOString() : null,
  }
}

/** One request at a time; a refusal is said under the form. */
async function ask(action) {
  if (sending.value) return
  sending.value = true
  invalid.value = ''
  try {
    await action()
  } catch (failure) {
    invalid.value = getErrorMessage(failure)
  } finally {
    sending.value = false
  }
}

/** The sums the client will see come from the server, never from this form. */
function showPreview() {
  if (preview.value) return
  invalid.value = problem()
  if (invalid.value) return
  const offer = body()
  return ask(async () => {
    const sums = (await quotesService.preview(offer))?.data
    preview.value = {
      ...offer,
      items: offer.items.map((item) => ({ ...item, lineTotal: Math.round(item.quantity * item.unitPrice * 100) / 100 })),
      taxAmount: sums.tax,
      total: sums.total,
    }
  })
}

function send() {
  const offer = body()
  return ask(async () => {
    if (latest.value) await quotesService.revise(latest.value.id, offer)
    else await quotesService.create(props.inquiryId, offer)
    editing.value = false
    preview.value = null
    await load()
    emit('changed')
  })
}

watch(() => props.inquiryId, () => {
  editing.value = false
  versions.value = []
  booking.value = null
  load()
}, { immediate: true })
</script>

<style scoped src="./deals.css"></style>
<style scoped>
.quote-panel { display: grid; gap: 12px; margin-top: 18px; padding-top: 14px; border-top: 1px solid var(--line); }
.quote-panel h3, .quote-panel p { margin: 0; }
.quiet { color: var(--ink-2); font-size: 14px; }
.failed { color: #a4312a; font-size: 14px; }
.latest { display: grid; gap: 8px; }
.link { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.latest__head { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 6px; }
.editor { display: grid; gap: 12px; }
.fld { display: grid; gap: 4px; font-size: 14px; }
.fld input, .fld select, .fld textarea { width: 100%; min-height: 44px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--card); color: var(--ink); font: inherit; }
.line { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 0; padding: 12px; border: 1px solid var(--line); border-radius: 10px; }
.line__what { grid-column: 1 / -1; }
.check { display: flex; align-items: center; gap: 8px; min-height: 44px; }
.pair { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px; align-items: end; }
.editor__actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
</style>
