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
        <ul>
          <li v-for="item in latest.items" :key="item.id">
            <span>{{ item.description }}<template v-if="Number(item.quantity) !== 1"> × {{ Number(item.quantity) }}</template>
              <small v-if="item.optionalAddOn"> ({{ t('quotes.optional') }})</small></span>
            <span>{{ formatMoney(item.lineTotal, latest.currency, locale) }}</span>
          </li>
        </ul>
        <p><b>{{ t('quotes.total') }}: {{ formatMoney(latest.total, latest.currency, locale) }}</b>
          <template v-if="latest.depositAmount"> · {{ t('quotes.deposit') }}: {{ formatMoney(latest.depositAmount, latest.currency, locale) }}</template>
          <template v-if="latest.expiresAt"> · {{ t('quotes.expires', { when: formatDay(latest.expiresAt, locale) }) }}</template></p>
        <p v-if="latest.status === 'DECLINED' && latest.note" class="quiet">{{ t('deals.declinedBecause', { reason: latest.note }) }}</p>
      </div>

      <BookingCard v-if="booking" side="vendor" :booking="booking" :currency="latest?.currency" @changed="load" />

      <button v-if="canWrite && !editing && loaded" type="button" class="deal-btn" data-testid="write-quote" @click="startEditing">
        {{ t(latest ? 'deals.newVersion' : 'deals.writeQuote') }}
      </button>

      <form v-if="editing" class="editor" novalidate @submit.prevent="send">
        <label class="fld"><span>{{ t('deals.form.title') }}</span><input v-model.trim="draft.title" type="text" maxlength="200" data-testid="quote-name"></label>
        <fieldset v-for="(item, index) in draft.items" :key="item.key" class="line">
          <legend>{{ t('deals.form.item', { n: index + 1 }) }}</legend>
          <label class="fld line__what"><span>{{ t('deals.form.description') }}</span><input v-model.trim="item.description" type="text" maxlength="500" :data-testid="`item-description-${index}`"></label>
          <label class="fld"><span>{{ t('deals.form.quantity') }}</span><input v-model.number="item.quantity" type="number" min="0.01" step="any"></label>
          <label class="fld"><span>{{ t('deals.form.price') }}</span><input v-model.number="item.unitPrice" type="number" min="0" step="any" :data-testid="`item-price-${index}`"></label>
          <label class="check"><input v-model="item.optionalAddOn" type="checkbox"> {{ t('quotes.optional') }}</label>
          <button v-if="draft.items.length > 1" type="button" class="deal-btn deal-btn--quiet" @click="draft.items.splice(index, 1)">{{ t('common.remove') }}</button>
        </fieldset>
        <button type="button" class="deal-btn" @click="addItem">{{ t('deals.form.addItem') }}</button>
        <div class="pair">
          <label class="fld"><span>{{ t('quotes.deposit') }}</span><input v-model.number="draft.depositAmount" type="number" min="0" step="any"></label>
          <label class="fld"><span>{{ t('deals.form.validUntil') }}</span><input v-model="draft.validUntil" type="date" :min="today"></label>
        </div>
        <label class="fld"><span>{{ t('deals.form.note') }}</span><textarea v-model.trim="draft.note" rows="2" maxlength="2000"></textarea></label>
        <p data-testid="quote-estimate"><b>{{ t('quotes.total') }}: {{ formatMoney(estimate, 'MKD', locale) }}</b></p>
        <p v-if="invalid" class="failed" role="alert">{{ invalid }}</p>
        <div class="editor__actions">
          <button type="button" class="deal-btn" :disabled="sending" @click="editing = false">{{ t('common.cancel') }}</button>
          <button type="submit" class="deal-btn deal-btn--main" :disabled="sending" data-testid="send-quote">{{ t('deals.form.send') }}</button>
        </div>
      </form>
    </template>
  </section>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BookingCard from '@/components/deals/BookingCard.vue'
import { bookingsService } from '@/services/bookings.service'
import { quotesService } from '@/services/quotes.service'
import { getErrorMessage } from '@/services/apiError'
import { formatDay, formatMoney } from '@/utils/agencyFormat'

/** The vendor's offer on one inquiry: write it, revise it, and the booking it became. */
const props = defineProps({
  inquiryId: { type: String, required: true },
  /** Staff may read the negotiation without being allowed to name a price. */
  mayWrite: { type: Boolean, default: true },
})
const emit = defineEmits(['changed'])

const { t, locale } = useI18n()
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
const blankItem = () => ({ key: ++nextKey, description: '', quantity: 1, unitPrice: '', optionalAddOn: false })
const draft = reactive({ title: '', note: '', items: [blankItem()], depositAmount: '', validUntil: '' })

const latest = computed(() => versions.value[0] || null)
// What was accepted is an agreement; changing the price afterwards is not the vendor's alone to do.
const canWrite = computed(() => props.mayWrite && latest.value?.status !== 'ACCEPTED')
const estimate = computed(() => draft.items.reduce((sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0), 0))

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
    note: from?.status === 'DECLINED' ? '' : from?.note || '',
    depositAmount: from?.depositAmount ?? '',
    validUntil: '',
    items: from?.items?.length
      ? from.items.map((item) => ({ ...blankItem(), description: item.description, quantity: Number(item.quantity), unitPrice: Number(item.unitPrice), optionalAddOn: item.optionalAddOn }))
      : [blankItem()],
  })
  invalid.value = ''
  editing.value = true
}

function addItem() {
  draft.items.push(blankItem())
}

function problem() {
  if (!draft.title) return t('deals.form.titleMissing')
  if (draft.items.some((item) => !item.description || item.unitPrice === '' || item.unitPrice < 0 || !(item.quantity > 0))) return t('deals.form.itemMissing')
  if (Number(draft.depositAmount) > estimate.value) return t('deals.form.depositTooLarge')
  return ''
}

async function send() {
  if (sending.value) return
  invalid.value = problem()
  if (invalid.value) return
  const body = {
    title: draft.title,
    note: draft.note || null,
    items: draft.items.map(({ description, quantity, unitPrice, optionalAddOn }) => ({ description, quantity, unitPrice, optionalAddOn })),
    depositAmount: Number(draft.depositAmount) > 0 ? Number(draft.depositAmount) : null,
    currency: 'MKD',
    // Good until the end of that day where the vendor is, not from its midnight.
    expiresAt: draft.validUntil ? new Date(`${draft.validUntil}T23:59:59`).toISOString() : null,
  }
  sending.value = true
  try {
    if (latest.value) await quotesService.revise(latest.value.id, body)
    else await quotesService.create(props.inquiryId, body)
    editing.value = false
    await load()
    emit('changed')
  } catch (failure) {
    invalid.value = getErrorMessage(failure)
  } finally {
    sending.value = false
  }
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
.latest__head { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 6px; }
.latest ul { margin: 0; padding: 0; list-style: none; }
.latest li { display: flex; justify-content: space-between; gap: 12px; padding: 5px 0; border-top: 1px solid var(--line); }
.editor { display: grid; gap: 12px; }
.fld { display: grid; gap: 4px; font-size: 14px; }
.fld input, .fld textarea { width: 100%; min-height: 44px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--card); color: var(--ink); font: inherit; }
.line { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 0; padding: 12px; border: 1px solid var(--line); border-radius: 10px; }
.line__what { grid-column: 1 / -1; }
.check { display: flex; align-items: center; gap: 8px; min-height: 44px; }
.pair { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.editor__actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
</style>
