<template>
  <BaseModal :open="!!request" :title="t('agencyAsks.answerTo', { name: request?.agencyName })" @close="$emit('close')">
    <form id="agency-reply" class="reply" novalidate @submit.prevent="save">
      <p class="about long"><b>{{ request?.service }}</b><template v-if="request?.date"> · {{ dayText(request.date, locale) }}</template><template v-if="request?.guests"> · {{ t('agencyQuotes.guestCount', { n: request.guests }) }}</template></p>
      <label class="long"><span>{{ t('agencyQuotes.answer') }}</span>
        <select v-model="form.answer" class="input" data-testid="reply-kind"><option value="OFFERED">{{ t('agencyAsks.offer') }}</option><option value="DECLINED">{{ t('agencyAsks.cannot') }}</option></select>
      </label>
      <template v-if="form.answer === 'OFFERED'">
        <template v-if="prices.length">
          <label><span>{{ t('agencyAsks.fromPartner') }}</span>
            <select v-model="chosenId" class="input" data-testid="reply-partner"><option value="">—</option><option v-for="price in prices" :key="price.id" :value="price.id">{{ price.service }} · {{ formatMoney(price.price, price.currency, locale) }}</option></select>
          </label>
          <label v-if="chosen && COUNTED.includes(chosen.basis)"><span>{{ t('vendorPrices.taken.quantity') }}</span><input v-model.number="quantity" class="input" type="number" min="1" step="any" inputmode="decimal" /></label>
        </template>
        <label><span>{{ t('agencyAsks.total') }} *</span><input v-model="form.price" class="input" type="number" min="0" step="0.01" inputmode="decimal" data-testid="reply-price" /></label>
        <label><span>{{ t('vendorPrices.currency') }}</span><select v-model="form.currency" class="input"><option>MKD</option><option>EUR</option></select></label>
        <label><span>{{ t('vendorPrices.until') }}</span><input v-model="form.validUntil" class="input" type="date" :min="localToday()" /></label>
        <label class="long"><span>{{ t('agencyQuotes.includes') }}</span><textarea v-model.trim="form.includes" class="input" rows="3" maxlength="2000"></textarea></label>
        <label class="long"><span>{{ t('vendorPrices.cancellation') }}</span><textarea v-model.trim="form.terms" class="input" rows="2" maxlength="2000"></textarea></label>
        <label v-if="request?.date" class="long tick"><input v-model="form.available" type="checkbox" data-testid="reply-free" /> {{ t('agencyAsks.free') }}</label>
        <p v-if="request?.dayBusy" class="long err">{{ t('agencyAsks.busy') }}</p>
      </template>
      <label class="long"><span>{{ t('agencyAsks.note') }}</span><textarea v-model.trim="form.note" class="input" rows="2" maxlength="2000"></textarea></label>
      <p v-if="form.answer === 'OFFERED'" class="long about">{{ t('agencyAsks.notBooked') }}</p>
      <p v-if="problem" class="err long" role="alert">{{ problem }}</p>
    </form>
    <template #footer>
      <button type="button" class="dialog-btn" :disabled="busy" @click="$emit('close')">{{ t('common.cancel') }}</button>
      <button type="submit" form="agency-reply" class="dialog-btn dialog-btn--main" :disabled="busy" data-testid="reply-send">{{ t('agencyAsks.send') }}</button>
    </template>
  </BaseModal>
</template>

<script setup>
/** An answer to an agency's request. A partner price is only a suggestion: what is sent is what is written here (VD-47, VD-48). */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import { dayText } from '@/composables/useAdminNames'
import { confirmDialog } from '@/composables/useConfirm'
import { localToday } from '@/composables/useLeadPipeline'
import { getErrorMessage } from '@/services/apiError'
import { vendorAgenciesService } from '@/services/vendorAgencies.service'
import { formatMoney } from '@/utils/agencyFormat'

const props = defineProps({ request: { type: Object, default: null } })
const emit = defineEmits(['close', 'saved'])
const { t, locale } = useI18n()

const COUNTED = ['HOUR', 'PERSON', 'PORTION', 'KILOGRAM', 'PIECE']
const form = reactive({})
const prices = ref([])
const chosenId = ref('')
const quantity = ref(1)
const busy = ref(false)
const problem = ref('')
const chosen = computed(() => prices.value.find((price) => price.id === chosenId.value))

watch(() => props.request, async (request) => {
  prices.value = []
  chosenId.value = ''
  problem.value = ''
  if (!request) return
  const last = request.versions[0]
  Object.assign(form, { answer: last?.answer || 'OFFERED', price: last?.price ?? '', currency: last?.currency || 'MKD', validUntil: last?.validUntil || '', includes: last?.includes || '',
    terms: last?.terms || '', note: last?.note || '', available: last?.available ?? !request.dayBusy })
  if (!request.partnershipId) return
  const mine = await vendorAgenciesService.prices(request.partnershipId).catch(() => [])
  if (props.request?.id === request.id) prices.value = mine.filter((price) => price.state === 'VALID')
}, { immediate: true })

watch(chosen, (price) => {
  if (!price) return
  const wanted = ['PERSON', 'PORTION'].includes(price.basis) ? props.request.guests || 1 : 1
  quantity.value = Math.max(wanted, price.minimum || 1)
  form.currency = price.currency
  if (price.terms && !form.terms) form.terms = price.terms
})
watch([chosen, quantity], () => {
  if (chosen.value) form.price = Math.round(chosen.value.price * (COUNTED.includes(chosen.value.basis) ? Number(quantity.value) || 0 : 1) * 100) / 100
}, { flush: 'post' })

async function save() {
  if (busy.value) return
  const offered = form.answer === 'OFFERED'
  problem.value = offered && !(Number(form.price) > 0) ? t('agencyQuotes.needPrice') : ''
  if (problem.value) return
  const ask = offered ? t('agencyAsks.confirmOffer', { price: formatMoney(Number(form.price), form.currency, locale.value), name: props.request.agencyName })
    : t('agencyAsks.confirmDecline', { name: props.request.agencyName })
  if (!(await confirmDialog(ask))) return
  busy.value = true
  try {
    emit('saved', await vendorAgenciesService.reply(props.request.id, { answer: form.answer, price: offered ? Number(form.price) : null, currency: offered ? form.currency : null,
      includes: form.includes || null, terms: form.terms || null, validUntil: offered ? form.validUntil || null : null, note: form.note || null,
      available: offered && props.request.date ? form.available : null }))
  } catch (failure) {
    problem.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.reply { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; }
.reply label:not(.tick) { display: grid; align-content: end; gap: 4px; font-size: 14px; }
.long { grid-column: 1 / -1; }
.tick { display: flex; align-items: center; gap: 10px; min-height: 44px; }
.tick input { width: 20px; height: 20px; }
.input { box-sizing: border-box; width: 100%; min-height: 44px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--card); color: var(--ink); font: inherit; }
.about { margin: 0; color: var(--ink-2); font-size: 14px; overflow-wrap: anywhere; }
.err { margin: 0; color: var(--rose-ink); }
</style>
